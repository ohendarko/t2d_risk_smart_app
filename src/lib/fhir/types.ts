/**
 * The small part of FHIR R4 this app reads. Every field is optional where the standard
 * makes it optional, so the compiler forces us to handle missing data.
 */
export interface Coding {
  system?: string;
  code?: string;
  display?: string;
}

export interface CodeableConcept {
  coding?: Coding[];
  text?: string;
}

export interface Reference {
  reference?: string;
  display?: string;
}

export interface HumanName {
  use?: string;
  text?: string;
  family?: string;
  given?: string[];
  prefix?: string[];
  suffix?: string[];
}

export interface Identifier {
  type?: CodeableConcept;
  system?: string;
  value?: string;
}

export interface Patient {
  resourceType: "Patient";
  id?: string;
  name?: HumanName[];
  gender?: string;
  birthDate?: string;
  identifier?: Identifier[];
}

export interface Condition {
  resourceType: "Condition";
  id?: string;
  code?: CodeableConcept;
  onsetDateTime?: string;
  abatementDateTime?: string;
}

export interface Encounter {
  resourceType: "Encounter";
  id?: string;
  class?: Coding;
  type?: CodeableConcept[];
  reasonCode?: CodeableConcept[];
  period?: { start?: string; end?: string };
}

export interface MedicationRequest {
  resourceType: "MedicationRequest";
  id?: string;
  status?: string;
  /** Either the drug itself, or a reference to a Medication resource that holds it. */
  medicationCodeableConcept?: CodeableConcept;
  medicationReference?: Reference;
  authoredOn?: string;
}

export interface Medication {
  resourceType: "Medication";
  id?: string;
  code?: CodeableConcept;
}

export interface Quantity {
  value?: number;
  unit?: string;
}

export interface Observation {
  resourceType: "Observation";
  id?: string;
  code?: CodeableConcept;
  encounter?: Reference;
  effectiveDateTime?: string;
  valueQuantity?: Quantity;
  component?: { code?: CodeableConcept; valueQuantity?: Quantity }[];
}

export interface Bundle<T> {
  resourceType: "Bundle";
  /** How many resources match in all. Servers may leave it out. */
  total?: number;
  link?: { relation?: string; url?: string }[];
  entry?: { fullUrl?: string; resource?: T }[];
}
