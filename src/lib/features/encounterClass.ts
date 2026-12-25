import { referencedId } from "@/lib/fhir/references";
import type { Encounter, Observation } from "@/lib/fhir/types";

/** The four training classes the model counts. Every other kind of visit is null. */
export type CountedClass = "ambulatory" | "emergency" | "inpatient" | "urgentcare";

/**
 * PARITY, settled in Stage 6 (ADR 0003). Training counted the classes in Synthea's CSV. In
 * FHIR, Synthea gives ambulatory, urgent care, wellness and outpatient visits one class,
 * AMB, and gives inpatient and skilled nursing stays one class, IMP.
 *
 * The visit's type and reason codes tell them apart. The tables below came from comparing
 * all visits of 2,258 synthetic people in both formats: every type and reason pair belonged
 * to a single class, except a check-up with no reason (see countedClass).
 */
const CHECK_UP = "185349003";
const URGENT_CARE = "702927004";

/** Visit types the CSV calls wellness or outpatient, whatever the reason. */
const NEVER_COUNTED_TYPES = new Set([
  "162673000", // General examination of patient
  "410620009", // Well child visit
  "308646001", // Death certification
  "33879002", // Vaccination
  "698314001", // Consultation for treatment
]);

/** Shared visit types whose class depends on the reason. Anything not listed is ambulatory. */
const CLASS_BY_TYPE_AND_REASON: Record<
  string,
  Record<string, "outpatient" | "urgentcare">
> = {
  // Patient encounter procedure
  "308335008": {
    "": "outpatient", // no reason given
    "389095005": "outpatient", // Contraception care
    "183996000": "outpatient", // Sterilization requested
    "1871000124103": "urgentcare", // Transition from acute care to home-health care
    "609588000": "urgentcare", // Total knee replacement
  },
  // Encounter for symptom
  "185345009": {
    "65363002": "outpatient", // Otitis media
  },
  // Encounter for problem
  "185347001": {
    "82423001": "outpatient", // Chronic pain
    "162573006": "outpatient", // Suspected lung cancer
    "254637007": "outpatient", // Non-small cell lung cancer
    "424132000": "outpatient", // Non-small cell lung cancer, stage 1
    "254632001": "outpatient", // Small cell lung cancer
    "67811000119102": "outpatient", // Small cell lung cancer, stage 1
  },
};

/** The reason on every skilled nursing stay, which the CSV keeps apart from inpatient. */
const TO_SKILLED_NURSING = "25675004";

/** `visitsWithLabs` holds the ids of visits at which a lab or vital sign was recorded. */
export function countedClass(
  encounter: Encounter,
  visitsWithLabs: ReadonlySet<string>,
): CountedClass | null {
  const type = encounter.type?.[0]?.coding?.[0]?.code ?? "";
  const reason = encounter.reasonCode?.[0]?.coding?.[0]?.code ?? "";
  switch (encounter.class?.code) {
    case "EMER":
      return "emergency";
    case "IMP":
      return reason === TO_SKILLED_NURSING ? null : "inpatient";
    case "AMB": {
      if (type === URGENT_CARE) return "urgentcare";
      if (NEVER_COUNTED_TYPES.has(type)) return null;
      if (type === CHECK_UP && !reason) {
        // The one case the codes cannot settle. Outpatient check-ups are where the model's
        // labs are taken; ambulatory ones almost never record any.
        return visitsWithLabs.has(encounter.id ?? "") ? null : "ambulatory";
      }
      const listed = CLASS_BY_TYPE_AND_REASON[type]?.[reason];
      if (listed) return listed === "urgentcare" ? "urgentcare" : null;
      return "ambulatory";
    }
    default:
      return null;
  }
}

export function visitsWithLabs(observations: Observation[]): Set<string> {
  return new Set(
    observations.flatMap((o) => referencedId(o.encounter) ?? []),
  );
}
