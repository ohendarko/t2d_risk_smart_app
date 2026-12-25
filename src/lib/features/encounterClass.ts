import type { Encounter } from "@/lib/fhir/types";

/** The four training classes the model counts. Every other kind of visit is null. */
export type CountedClass = "ambulatory" | "emergency" | "inpatient" | "urgentcare";

const URGENT_CARE_TYPES = new Set(["702927004"]);
const WELLNESS_TYPES = new Set([
  "162673000", // General examination of patient
  "185349003", // Encounter for check up
  "410620009", // Well child visit
]);
const OUTPATIENT_TYPES = new Set(["371883000"]);
const SKILLED_NURSING_TYPES = new Set(["305336008"]);

/**
 * PARITY: training counted Synthea's CSV classes, which keep ambulatory, urgent care,
 * wellness and outpatient visits apart. Synthea's FHIR gives all four the class AMB, and
 * gives both inpatient and skilled nursing stays IMP. The visit type code separates them
 * here. Stage 6 checks this against the CSV.
 */
export function countedClass(encounter: Encounter): CountedClass | null {
  const types = (encounter.type ?? []).flatMap(
    (type) => type.coding?.map((c) => c.code ?? "") ?? [],
  );
  const isAny = (codes: Set<string>) => types.some((code) => codes.has(code));
  switch (encounter.class?.code) {
    case "EMER":
      return "emergency";
    case "IMP":
      return isAny(SKILLED_NURSING_TYPES) ? null : "inpatient";
    case "AMB":
      if (isAny(URGENT_CARE_TYPES)) return "urgentcare";
      if (isAny(WELLNESS_TYPES) || isAny(OUTPATIENT_TYPES)) return null;
      return "ambulatory";
    default:
      return null;
  }
}
