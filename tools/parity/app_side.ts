/**
 * App side: runs the app's own checkEligibility and buildFeatures on Synthea's FHIR bundles.
 * No network calls. Writes data/app.json in the same shape as data/reference.json.
 *
 *   npx tsx tools/parity/app_side.ts
 *
 * The first run also saves data/trimmed/: one small file per patient with type 2 diabetes,
 * holding only the resources the app would fetch. Later runs read those and take seconds.
 */
import fs from "node:fs";
import path from "node:path";
import { buildFeatures } from "@/lib/features/build";
import { checkEligibility } from "@/lib/features/eligibility";
import {
  BMI_CODE,
  BP_PANEL_CODES,
  EGFR_CODE,
  HBA1C_CODE,
  SYSTOLIC_CODE,
  T2D_CODE,
} from "@/lib/fhir/codes";
import { type PatientRecord, withMedicationCodes } from "@/lib/fhir/record";
import type { Medication, MedicationRequest, Observation, Patient } from "@/lib/fhir/types";

const DATA = process.env.PARITY_DATA ?? path.join(import.meta.dirname, "data");
const TRIMMED = path.join(DATA, "trimmed");

interface TrimmedPatient {
  patient: Patient & { id: string };
  record: PatientRecord;
}
type AnyResource = { resourceType: string };

const LAB_CODES = new Set([
  HBA1C_CODE,
  BMI_CODE,
  EGFR_CODE,
  SYSTOLIC_CODE,
  ...BP_PANEL_CODES,
]);

function trim(resources: AnyResource[]): TrimmedPatient {
  const all = <T>(type: string) =>
    resources.filter((r) => r.resourceType === type) as T[];
  return {
    patient: all<Patient & { id: string }>("Patient")[0],
    record: {
      encounters: all("Encounter"),
      conditions: all("Condition"),
      medications: withMedicationCodes(
        all<MedicationRequest>("MedicationRequest"),
        all<Medication>("Medication"),
      ),
      observations: all<Observation>("Observation").filter((o) =>
        o.code?.coding?.some((c) => LAB_CODES.has(c.code ?? "")),
      ),
    },
  };
}

function trimAll(): void {
  const source = path.join(DATA, "fhir");
  const partial = `${TRIMMED}.partial`;
  fs.rmSync(partial, { recursive: true, force: true });
  fs.mkdirSync(partial);
  for (const file of fs.readdirSync(source)) {
    const bytes = fs.readFileSync(path.join(source, file));
    // Most people have no diabetes. A byte search is far quicker than parsing their file.
    if (!bytes.includes(`"${T2D_CODE}"`)) continue;
    const bundle = JSON.parse(bytes.toString("utf8")) as {
      entry: { resource: AnyResource }[];
    };
    const trimmed = trim(bundle.entry.map((e) => e.resource));
    fs.writeFileSync(
      path.join(partial, `${trimmed.patient.id}.json`),
      JSON.stringify(trimmed),
    );
  }
  // Renamed only once complete, so an interrupted run is never mistaken for a full one.
  fs.renameSync(partial, TRIMMED);
}

if (!fs.existsSync(TRIMMED)) trimAll();

const patients: Record<string, unknown> = {};
const errors: Record<string, string> = {};
for (const file of fs.readdirSync(TRIMMED).sort()) {
  const { patient, record } = JSON.parse(
    fs.readFileSync(path.join(TRIMMED, file), "utf8"),
  ) as TrimmedPatient;
  const starts = record.encounters
    .map((e) => e.period?.start)
    .filter((s): s is string => Boolean(s))
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  const { eligible, indexDate } = checkEligibility(
    patient,
    record.conditions,
    starts[0] ?? null,
  );
  if (!eligible || !indexDate) continue;
  try {
    const { features } = buildFeatures(patient, record, indexDate);
    patients[patient.id] = { index_date: indexDate, features };
  } catch (error) {
    errors[patient.id] = error instanceof Error ? error.message : String(error);
  }
}
fs.writeFileSync(
  path.join(DATA, "app.json"),
  JSON.stringify({ patients, errors }, null, 1),
);
console.log(
  `${Object.keys(patients).length} eligible patients, ${Object.keys(errors).length} that could not be scored`,
);
