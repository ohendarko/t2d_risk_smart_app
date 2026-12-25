import { anyOf, CF_DIABETES_CODE, SNOMED, T2D_CODE } from "./codes";
import { statusOf } from "./errors";
import type { FhirRequester } from "./patients";
import type { Bundle, Condition, Encounter, Patient } from "./types";

/** The characters FHIR allows in an id. Anything else never reaches a request URL. */
const FHIR_ID = /^[A-Za-z0-9.-]{1,64}$/;

/** Returns the patient, or null when the server has no such patient. */
export async function fetchPatient(
  client: FhirRequester,
  id: string,
  signal?: AbortSignal,
): Promise<Patient | null> {
  if (!FHIR_ID.test(id)) return null;
  try {
    return await client.request<Patient>({ url: `Patient/${id}`, signal });
  } catch (error) {
    // 410 means "deleted".
    if ([404, 410].includes(statusOf(error) ?? 0)) return null;
    throw error;
  }
}

export interface EligibilityRecords {
  conditions: Condition[];
  firstEncounterDate: string | null;
}

/** Only what the eligibility rules need. The full record waits for "Predict risk". */
export async function fetchEligibilityRecords(
  client: FhirRequester,
  patientId: string,
  signal?: AbortSignal,
): Promise<EligibilityRecords> {
  const conditionQuery = new URLSearchParams({
    patient: patientId,
    code: anyOf(SNOMED, T2D_CODE, CF_DIABETES_CODE),
  });
  const encounterQuery = new URLSearchParams({
    patient: patientId,
    _sort: "date",
    _count: "1",
  });
  const [conditions, encounters] = await Promise.all([
    client.request<Condition[]>(
      { url: `Condition?${conditionQuery}`, signal },
      { pageLimit: 0, flat: true },
    ),
    client.request<Bundle<Encounter>>({
      url: `Encounter?${encounterQuery}`,
      signal,
    }),
  ]);
  return {
    conditions: conditions.filter((c) => c?.resourceType === "Condition"),
    firstEncounterDate:
      encounters.entry?.find((e) => e.resource?.resourceType === "Encounter")
        ?.resource?.period?.start ?? null,
  };
}

/** The medical record number: the identifier whose type is coded "MR". */
export function medicalRecordNumber(patient: Patient): string | null {
  return (
    patient.identifier?.find((identifier) =>
      identifier.type?.coding?.some((c) => c.code === "MR"),
    )?.value ?? null
  );
}
