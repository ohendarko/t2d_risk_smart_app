import { addDays, type IsoDate } from "@/lib/features/dates";
import { referencedId } from "./references";
import {
  anyOf,
  BMI_CODE,
  BP_PANEL_CODES,
  EGFR_CODE,
  HBA1C_CODE,
  LOINC,
  SYSTOLIC_CODE,
} from "./codes";
import type { FhirRequester } from "./patients";
import type {
  Condition,
  Encounter,
  Medication,
  MedicationRequest,
  Observation,
} from "./types";

export interface PatientRecord {
  encounters: Encounter[];
  conditions: Condition[];
  medications: MedicationRequest[];
  observations: Observation[];
}

type Resource = { resourceType: string };

const PAGE_SIZE = "200";

/**
 * Fetches everything the 13 features need, following every page. The searches only save
 * download time. Each window is a day or more wider than the rule it serves, because
 * servers differ on time zones; src/lib/features applies the exact rules.
 */
export async function fetchRecord(
  client: FhirRequester,
  patientId: string,
  indexDate: IsoDate,
  signal?: AbortSignal,
): Promise<PatientRecord> {
  const search = (
    type: string,
    params: [string, string][],
  ): Promise<Resource[]> => {
    const query = new URLSearchParams([
      ["patient", patientId],
      ...params,
      ["_count", PAGE_SIZE],
    ]);
    return client.request<Resource[]>(
      { url: `${type}?${query}`, signal },
      { pageLimit: 0, flat: true },
    );
  };

  const [encounters, conditions, medications, observations] = await Promise.all(
    [
      search("Encounter", [["date", `ge${addDays(indexDate, -731)}`]]),
      search("Condition", []),
      search("MedicationRequest", [
        // No date limit: later renewals help show which drugs were being taken at the time.
        // Also return the Medication resources that some prescriptions point to.
        ["_include", "MedicationRequest:medication"],
      ]),
      search("Observation", [
        [
          "code",
          anyOf(
            LOINC,
            HBA1C_CODE,
            BMI_CODE,
            EGFR_CODE,
            SYSTOLIC_CODE,
            ...BP_PANEL_CODES,
          ),
        ],
        ["date", `ge${addDays(indexDate, -1096)}`],
        ["date", `lt${addDays(indexDate, 2)}`],
      ]),
    ],
  );
  return {
    encounters: ofType<Encounter>(encounters, "Encounter"),
    conditions: ofType<Condition>(conditions, "Condition"),
    medications: withMedicationCodes(
      ofType<MedicationRequest>(medications, "MedicationRequest"),
      ofType<Medication>(medications, "Medication"),
    ),
    observations: ofType<Observation>(observations, "Observation"),
  };
}

/** Results can also hold included resources, or an OperationOutcome from the server. */
function ofType<T extends Resource>(
  resources: Resource[],
  type: T["resourceType"],
): T[] {
  return resources.filter((r): r is T => r?.resourceType === type);
}

/** Copies the drug code onto prescriptions that only refer to a Medication resource. */
export function withMedicationCodes(
  requests: MedicationRequest[],
  medications: Medication[],
): MedicationRequest[] {
  const codes = new Map(medications.map((m) => [m.id, m.code]));
  return requests.map((request) => {
    if (request.medicationCodeableConcept) return request;
    const id = referencedId(request.medicationReference);
    return {
      ...request,
      medicationCodeableConcept: id ? codes.get(id) : undefined,
    };
  });
}
