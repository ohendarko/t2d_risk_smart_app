import type { MedicationRequest } from "@/lib/fhir/types";
import { addDays, type IsoDate, toUtcDate } from "./dates";

/**
 * Long-term medicines are renewed about once a year, at a routine visit. This allows a
 * month's slack. Any limit from 372 to 450 days gave almost the same result in Stage 6.
 */
const RENEWAL_DAYS = 400;

/** Prescriptions with these statuses were never taken. */
const NEVER_TAKEN = new Set(["cancelled", "draft", "entered-in-error"]);

export interface MedicationStart {
  medication: MedicationRequest;
  code: string;
  date: IsoDate;
}

/**
 * PARITY, settled in Stage 6 (ADR 0003). Training counted a drug as active if its CSV STOP
 * date was empty, or on or after the index date. FHIR has no stop date, only a status as of
 * today, so a drug started before the index date counts as active if either:
 *
 * 1. a prescription from before the index date is still "active" today; or
 * 2. it was prescribed in the 400 days before the index date and again on or after it, so
 *    it was most likely being taken in between.
 *
 * Rule 2 uses later records to work out what was true on the index date, as a STOP date
 * does. For a diagnosis made today there are no later records and the status is enough.
 *
 * Returns the prescriptions from before the index date of every drug active on it.
 */
export function activePrescriptions(
  medications: MedicationRequest[],
  indexDate: IsoDate,
): MedicationStart[] {
  const byCode = new Map<string, MedicationStart[]>();
  for (const medication of medications) {
    const code = medication.medicationCodeableConcept?.coding?.[0]?.code;
    const date = toUtcDate(medication.authoredOn);
    if (!code || !date || NEVER_TAKEN.has(medication.status ?? "")) continue;
    const starts = byCode.get(code) ?? [];
    starts.push({ medication, code, date });
    byCode.set(code, starts);
  }

  const renewedSince = addDays(indexDate, -RENEWAL_DAYS);
  return [...byCode.values()].flatMap((starts) => {
    const before = starts.filter((s) => s.date < indexDate);
    const stillActive = before.some((s) => s.medication.status === "active");
    const continued =
      before.some((s) => s.date >= renewedSince) &&
      starts.some((s) => s.date >= indexDate);
    return stillActive || continued ? before : [];
  });
}
