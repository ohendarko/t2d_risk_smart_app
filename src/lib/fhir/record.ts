import { addDays, type IsoDate } from "@/lib/features/dates";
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
  MedicationRequest,
  Observation,
} from "./types";

export interface PatientRecord {
  encounters: Encounter[];
  conditions: Condition[];
  medications: MedicationRequest[];
  observations: Observation[];
}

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
  const search = async <T extends { resourceType: string }>(
    type: T["resourceType"],
    params: [string, string][],
  ): Promise<T[]> => {
    const query = new URLSearchParams([
      ["patient", patientId],
      ...params,
      ["_count", PAGE_SIZE],
    ]);
    const found = await client.request<T[]>(
      { url: `${type}?${query}`, signal },
      { pageLimit: 0, flat: true },
    );
    // Servers may add an OperationOutcome to a page of results.
    return found.filter((resource) => resource?.resourceType === type);
  };

  const [encounters, conditions, medications, observations] = await Promise.all(
    [
      search<Encounter>("Encounter", [["date", `ge${addDays(indexDate, -731)}`]]),
      search<Condition>("Condition", []),
      search<MedicationRequest>("MedicationRequest", [
        ["authoredon", `lt${addDays(indexDate, 1)}`],
      ]),
      search<Observation>("Observation", [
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
  return { encounters, conditions, medications, observations };
}
