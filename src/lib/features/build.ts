import {
  BMI_CODE,
  EGFR_CODE,
  hasCode,
  HBA1C_CODE,
  LOINC,
  PREDIABETES_CODE,
  SNOMED,
  SYSTOLIC_CODE,
} from "@/lib/fhir/codes";
import { ageOn } from "@/lib/fhir/format";
import type { PatientRecord } from "@/lib/fhir/record";
import type {
  CodeableConcept,
  Condition,
  MedicationRequest,
  Observation,
  Patient,
} from "@/lib/fhir/types";
import { type FeatureName, type Features, parseFeatures } from "@/lib/model/schema";
import { addDays, type IsoDate, toUtcDate, toWrittenDate } from "./dates";
import {
  type CountedClass,
  countedClass,
  visitsWithLabs,
} from "./encounterClass";
import { activePrescriptions } from "./medications";

export const ENCOUNTER_WINDOW_DAYS = 730;
export const LAB_WINDOW_DAYS = 1095;

/** The records behind one feature. Shown to the clinician; never leaves the browser. */
export interface Provenance {
  resourceType:
    | "Patient"
    | "Encounter"
    | "Condition"
    | "MedicationRequest"
    | "Observation";
  items: { label: string; date: IsoDate }[];
}

export interface BuiltFeatures {
  features: Features;
  provenance: Record<FeatureName, Provenance>;
}

/**
 * Builds the 13 model inputs, following docs/reference/features.sql rule for rule.
 * Pure: no network, no clock. Throws FeatureError if the model could not accept a value.
 */
export function buildFeatures(
  patient: Patient,
  record: PatientRecord,
  indexDate: IsoDate,
): BuiltFeatures {
  const visits = visitsByClass(record, indexDate);
  const prediabetes = priorPrediabetes(record.conditions, indexDate);
  const conditions = activeConditions(record.conditions, indexDate);
  const medications = activeMedications(record.medications, indexDate);
  const lab = (code: string) => latestLab(record.observations, code, indexDate);
  const hba1c = lab(HBA1C_CODE);
  const bmi = lab(BMI_CODE);
  const sbp = lab(SYSTOLIC_CODE);
  const egfr = lab(EGFR_CODE);

  const features = parseFeatures({
    age_at_index: ageOn(patient.birthDate, indexDate),
    gender: modelGender(patient.gender),
    prior_ambulatory_2y: visits.ambulatory.length,
    prior_emergency_2y: visits.emergency.length,
    prior_inpatient_2y: visits.inpatient.length,
    prior_urgentcare_2y: visits.urgentcare.length,
    prior_prediabetes: prediabetes.length > 0 ? 1 : 0,
    active_conditions_at_index: conditions.length,
    active_medications_at_index: medications.length,
    hba1c_latest: hba1c?.value ?? null,
    bmi_latest: bmi?.value ?? null,
    sbp_latest: sbp?.value ?? null,
    egfr_latest: egfr?.value ?? null,
  });

  const from = (
    resourceType: Provenance["resourceType"],
    items: Provenance["items"],
  ): Provenance => ({ resourceType, items });
  const fromLab = (found: Lab | null) =>
    from("Observation", found ? [{ label: found.label, date: found.date }] : []);
  // parseFeatures has already rejected a patient with no usable birth date.
  const born = [{ label: "Birth date", date: patient.birthDate ?? "" }];

  return {
    features,
    provenance: {
      age_at_index: from("Patient", born),
      gender: from("Patient", []),
      prior_ambulatory_2y: from("Encounter", visits.ambulatory),
      prior_emergency_2y: from("Encounter", visits.emergency),
      prior_inpatient_2y: from("Encounter", visits.inpatient),
      prior_urgentcare_2y: from("Encounter", visits.urgentcare),
      prior_prediabetes: from("Condition", prediabetes),
      active_conditions_at_index: from("Condition", conditions),
      active_medications_at_index: from("MedicationRequest", medications),
      hba1c_latest: fromLab(hba1c),
      bmi_latest: fromLab(bmi),
      sbp_latest: fromLab(sbp),
      egfr_latest: fromLab(egfr),
    },
  };
}

type Item = Provenance["items"][number];

/** Any other recorded gender is left out, and the schema then reports it by name. */
function modelGender(gender: string | undefined): "M" | "F" | undefined {
  if (gender === "male") return "M";
  if (gender === "female") return "F";
  return undefined;
}

/** SQL "enc": start >= index - 730 days and start < index. The index day does not count. */
function visitsByClass(
  record: PatientRecord,
  indexDate: IsoDate,
): Record<CountedClass, Item[]> {
  const from = addDays(indexDate, -ENCOUNTER_WINDOW_DAYS);
  const visits: Record<CountedClass, Item[]> = {
    ambulatory: [],
    emergency: [],
    inpatient: [],
    urgentcare: [],
  };
  const withLabs = visitsWithLabs(record.observations);
  for (const encounter of record.encounters) {
    const date = toUtcDate(encounter.period?.start);
    const visitClass = countedClass(encounter, withLabs);
    if (visitClass && date && date >= from && date < indexDate) {
      visits[visitClass].push({ label: labelOf(encounter.type?.[0]), date });
    }
  }
  return visits;
}

/** SQL "cond": every rule there also requires onset_date < index_date. */
function startedBefore(conditions: Condition[], indexDate: IsoDate) {
  return conditions.flatMap((condition) => {
    const date = toWrittenDate(condition.onsetDateTime);
    return date && date < indexDate ? [{ condition, date }] : [];
  });
}

function priorPrediabetes(conditions: Condition[], indexDate: IsoDate): Item[] {
  return startedBefore(conditions, indexDate)
    .filter(({ condition }) => hasCode(condition.code, SNOMED, PREDIABETES_CODE))
    .map(({ condition, date }) => ({ label: labelOf(condition.code), date }));
}

/** Not resolved, or resolved on or after the index date. Each code counts once. */
function activeConditions(conditions: Condition[], indexDate: IsoDate): Item[] {
  return onePerCode(
    startedBefore(conditions, indexDate)
      .filter(({ condition }) => {
        const resolved = toWrittenDate(condition.abatementDateTime);
        return resolved === null || resolved >= indexDate;
      })
      .map(({ condition, date }) => ({ concept: condition.code, date })),
  );
}

/** SQL "meds": started before the index date and not stopped before it. Each code once. */
function activeMedications(
  medications: MedicationRequest[],
  indexDate: IsoDate,
): Item[] {
  return onePerCode(
    activePrescriptions(medications, indexDate).map(({ medication, date }) => ({
      concept: medication.medicationCodeableConcept,
      date,
    })),
  );
}

interface Lab extends Item {
  value: number;
}

/**
 * SQL "labs": the latest numeric value from index - 1095 days up to AND INCLUDING the index
 * day. That differs from visits, conditions and medications, which stop the day before.
 */
function latestLab(
  observations: Observation[],
  code: string,
  indexDate: IsoDate,
): Lab | null {
  const from = addDays(indexDate, -LAB_WINDOW_DAYS);
  let latest: (Lab & { time: number }) | null = null;
  for (const observation of observations) {
    const date = toUtcDate(observation.effectiveDateTime);
    const value = numericValue(observation, code);
    if (!date || value === null || date < from || date > indexDate) continue;
    const time = Date.parse(observation.effectiveDateTime ?? "");
    if (!latest || time > latest.time) {
      latest = { value, date, time, label: labelOf(observation.code) };
    }
  }
  return latest;
}

/** The value may stand alone, or be one component of a panel, as blood pressure usually is. */
function numericValue(observation: Observation, code: string): number | null {
  const parts = [observation, ...(observation.component ?? [])];
  for (const part of parts) {
    const value = part.valueQuantity?.value;
    if (hasCode(part.code, LOINC, code) && typeof value === "number") {
      return toOneDecimal(value);
    }
  }
  return null;
}

/**
 * The training CSV holds lab values to one decimal place, while FHIR servers keep more.
 * Rounding half up on the decimal digits avoids binary surprises such as 30.15 -> 30.1.
 */
function toOneDecimal(value: number): number {
  return Number(`${Math.round(Number(`${value}e1`))}e-1`);
}

/** SQL COUNT(DISTINCT code): keeps the earliest entry for each code. */
function onePerCode(
  entries: { concept: CodeableConcept | undefined; date: IsoDate }[],
): Item[] {
  const byCode = new Map<string, Item>();
  for (const { concept, date } of entries) {
    const code = concept?.coding?.[0]?.code;
    if (!code) continue;
    const seen = byCode.get(code);
    if (!seen || date < seen.date) {
      byCode.set(code, { label: labelOf(concept), date });
    }
  }
  return [...byCode.values()];
}

function labelOf(concept: CodeableConcept | undefined): string {
  return concept?.text ?? concept?.coding?.[0]?.display ?? "No description";
}
