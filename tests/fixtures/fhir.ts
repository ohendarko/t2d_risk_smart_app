import type { PatientRecord } from "@/lib/fhir/record";
import type {
  Condition,
  Encounter,
  MedicationRequest,
  Observation,
  Patient,
} from "@/lib/fhir/types";

/** Short builders for hand-made FHIR resources: each test states only what matters to it. */

export const INDEX = "2015-06-01";

const snomed = (code: string) => ({
  coding: [{ system: "http://snomed.info/sct", code }],
});
/** A visit's reason, for tests where it decides the visit's class. */
export const because = (code: string): Partial<Encounter> => ({
  reasonCode: [snomed(code)],
});
const loinc = (code: string) => ({
  coding: [{ system: "http://loinc.org", code }],
});

export const patient: Patient = {
  resourceType: "Patient",
  gender: "female",
  birthDate: "1960-01-15",
};

export const visit = (
  start: string,
  classCode = "EMER",
  typeCode = "50849002",
  extra: Partial<Encounter> = {},
): Encounter => ({
  resourceType: "Encounter",
  class: { code: classCode },
  type: [snomed(typeCode)],
  period: { start },
  ...extra,
});

export const condition = (
  code: string,
  onsetDateTime?: string,
  abatementDateTime?: string,
): Condition => ({
  resourceType: "Condition",
  code: snomed(code),
  onsetDateTime,
  abatementDateTime,
});

export const medication = (
  code: string,
  authoredOn: string,
  status = "active",
  extra: Partial<MedicationRequest> = {},
): MedicationRequest => ({
  resourceType: "MedicationRequest",
  status,
  medicationCodeableConcept: {
    coding: [
      { system: "http://www.nlm.nih.gov/research/umls/rxnorm", code },
    ],
  },
  authoredOn,
  ...extra,
});

export const lab = (
  code: string,
  effectiveDateTime: string,
  value?: number,
  extra: Partial<Observation> = {},
): Observation => ({
  resourceType: "Observation",
  code: loinc(code),
  effectiveDateTime,
  valueQuantity: value === undefined ? undefined : { value },
  ...extra,
});

export const bpPanel = (
  effectiveDateTime: string,
  systolic: number,
  panelCode = "85354-9",
): Observation => ({
  resourceType: "Observation",
  code: loinc(panelCode),
  effectiveDateTime,
  component: [
    { code: loinc("8462-4"), valueQuantity: { value: 80 } },
    { code: loinc("8480-6"), valueQuantity: { value: systolic } },
  ],
});

export const record = (parts: Partial<PatientRecord> = {}): PatientRecord => ({
  encounters: [],
  conditions: [],
  medications: [],
  observations: [],
  ...parts,
});
