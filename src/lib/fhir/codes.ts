import type { CodeableConcept } from "./types";

/** Codes from docs/reference/*.sql, written once so searches and rules cannot disagree. */
export const SNOMED = "http://snomed.info/sct";
export const LOINC = "http://loinc.org";

export const T2D_CODE = "44054006";
export const CF_DIABETES_CODE = "427089005";
export const PREDIABETES_CODE = "714628002";

/** A FHIR token search value: system|code, comma-separated for "any of these". */
export function anyOf(system: string, ...codes: string[]): string {
  return codes.map((code) => `${system}|${code}`).join(",");
}

/** True if the concept carries this code. A coding with no system is accepted on code alone. */
export function hasCode(
  concept: CodeableConcept | undefined,
  system: string,
  code: string,
): boolean {
  return (
    concept?.coding?.some(
      (c) => c.code === code && (!c.system || c.system === system),
    ) ?? false
  );
}
