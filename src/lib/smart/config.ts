/** SMART client settings. The FHIR server URL is public by design (NEXT_PUBLIC_). */
export const CLIENT_ID = "t2d-risk-smart";
export const REDIRECT_PATH = "/callback";

/**
 * openid fhirUser        who the signed-in clinician is
 * user/X.rs              read and search resource X, for the patients this clinician may see
 * No write scopes, and no offline_access: the session ends when the token expires.
 */
export const SCOPES = [
  "openid",
  "fhirUser",
  "user/Patient.rs",
  "user/Condition.rs",
  "user/Encounter.rs",
  "user/MedicationRequest.rs",
  "user/Observation.rs",
].join(" ");

export function fhirServerUrl(): string | null {
  // Next.js replaces this exact expression at build time, so it must be written out in full.
  return process.env.NEXT_PUBLIC_FHIR_ISS?.trim() || null;
}
