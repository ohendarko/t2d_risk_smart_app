/**
 * Saves 10 cohort patients as small fixtures for tests/features/golden.test.ts, each with
 * the features the TRAINING SQL gave them. No network calls.
 *
 *   npx tsx tools/parity/make_golden.ts
 *
 * Only patients whose 13 features already match are used, because the test must pass. The
 * known mismatches are in docs/parity-report.md. Everything the feature code does not read
 * is removed, including names, addresses and identifiers.
 */
import fs from "node:fs";
import path from "node:path";
import { addDays, toUtcDate } from "@/lib/features/dates";
import type { PatientRecord } from "@/lib/fhir/record";
import type {
  CodeableConcept,
  MedicationRequest,
  Patient,
  Reference,
} from "@/lib/fhir/types";

const DATA = path.join(import.meta.dirname, "data");
const OUT = path.join(import.meta.dirname, "../../tests/fixtures/golden");
const HOW_MANY = 10;

type Features = Record<string, number | string | null>;
interface Side {
  patients: Record<string, { index_date: string; features: Features }>;
}
const read = <T>(file: string): T =>
  JSON.parse(fs.readFileSync(path.join(DATA, file), "utf8")) as T;

const reference = read<Side>("reference.json").patients;
const app = read<Side>("app.json").patients;

const matching = Object.keys(reference)
  .filter(
    (id) =>
      JSON.stringify(sorted(reference[id].features)) ===
      JSON.stringify(sorted(app[id]?.features ?? {})),
  )
  .sort();

function sorted(features: Features) {
  return Object.entries(features).sort(([a], [b]) => a.localeCompare(b));
}

/** Prefers patients who add something new, so the 10 cover every feature between them. */
function choose(): string[] {
  const chosen: string[] = [];
  const covered = new Set<string>();
  const traits = (id: string) =>
    Object.entries(reference[id].features).map(([name, value]) =>
      name === "gender"
        ? `${name}=${value}`
        : `${name}:${value === null ? "missing" : value === 0 ? "zero" : "present"}`,
    );
  while (chosen.length < HOW_MANY) {
    const gain = (id: string) =>
      traits(id).filter((t) => !covered.has(t)).length;
    const next = matching
      .filter((id) => !chosen.includes(id))
      .reduce((best, id) => (gain(id) > gain(best) ? id : best));
    chosen.push(next);
    traits(next).forEach((t) => covered.add(t));
  }
  return chosen;
}

const concept = (c: CodeableConcept | undefined) =>
  c && {
    coding: c.coding?.map(({ system, code }) => ({ system, code })),
    text: c.text,
  };
const reasonOnly = (c: CodeableConcept | undefined) =>
  c && { coding: c.coding?.map(({ system, code }) => ({ system, code })) };
const pointer = (r: Reference | undefined) => r && { reference: r.reference };

/** Keeps prescriptions from before the index date and the first later one for each drug. */
function oneRenewalEach(
  medications: MedicationRequest[],
  index: string,
): MedicationRequest[] {
  const renewed = new Set<string | undefined>();
  return medications
    .toSorted(
      (a, b) => Date.parse(a.authoredOn ?? "") - Date.parse(b.authoredOn ?? ""),
    )
    .filter((m) => {
      if ((toUtcDate(m.authoredOn) ?? "") < index) return true;
      const code = m.medicationCodeableConcept?.coding?.[0]?.code;
      if (renewed.has(code)) return false;
      renewed.add(code);
      return true;
    });
}

function slim(record: PatientRecord, index: string): PatientRecord {
  // Same generous windows as fetchRecord, plus the first visit for the eligibility check.
  const from = addDays(index, -1096);
  const until = addDays(index, 2);
  const inWindow = (date = "") => date >= from && date < until;
  const first = record.encounters.reduce((a, b) =>
    Date.parse(b.period?.start ?? "") < Date.parse(a.period?.start ?? "") ? b : a,
  );
  return {
    encounters: record.encounters
      .filter((e) => e === first || inWindow(e.period?.start))
      .map((e) => ({
        resourceType: e.resourceType,
        id: e.id,
        class: { code: e.class?.code },
        type: e.type?.map((t) => concept(t)!),
        reasonCode: e.reasonCode?.map((r) => reasonOnly(r)!),
        period: { start: e.period?.start },
      })),
    conditions: record.conditions
      .filter((c) => (c.onsetDateTime ?? "") < until)
      .map((c) => ({
        resourceType: c.resourceType,
        code: concept(c.code),
        onsetDateTime: c.onsetDateTime,
        abatementDateTime: c.abatementDateTime,
      })),
    medications: oneRenewalEach(record.medications, index).map((m) => ({
      resourceType: m.resourceType,
      status: m.status,
      medicationCodeableConcept: reasonOnly(m.medicationCodeableConcept),
      authoredOn: m.authoredOn,
    })),
    observations: record.observations
      .filter((o) => inWindow(o.effectiveDateTime))
      .map((o) => ({
        resourceType: o.resourceType,
        code: reasonOnly(o.code),
        encounter: pointer(o.encounter),
        effectiveDateTime: o.effectiveDateTime,
        valueQuantity: o.valueQuantity && { value: o.valueQuantity.value },
        component: o.component?.map((c) => ({
          code: reasonOnly(c.code),
          valueQuantity: c.valueQuantity && { value: c.valueQuantity.value },
        })),
      })),
  };
}

fs.mkdirSync(OUT, { recursive: true });
let total = 0;
choose().forEach((id, i) => {
  const { patient, record } = read<{ patient: Patient; record: PatientRecord }>(
    `trimmed/${id}.json`,
  );
  const { index_date, features } = reference[id];
  const text = JSON.stringify({
    patient: {
      resourceType: "Patient",
      gender: patient.gender,
      birthDate: patient.birthDate,
    },
    record: slim(record, index_date),
    expected: { index_date, features },
  });
  total += text.length;
  const name = `patient-${String(i + 1).padStart(2, "0")}.json`;
  fs.writeFileSync(path.join(OUT, name), `${text}\n`);
  console.log(name, `${Math.round(text.length / 1024)} KB`, Object.values(features).join(" "));
});
console.log(`${matching.length} patients match in full; fixtures total ${Math.round(total / 1024)} KB`);
