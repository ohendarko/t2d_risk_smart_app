/**
 * Dates as plain YYYY-MM-DD text. Text in this form sorts and compares in date order, and
 * has no time zone to go wrong.
 */
export type IsoDate = string;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The UTC calendar date of a FHIR date or timestamp, because the training data's timestamps
 * are UTC. A date without a time is already a calendar date and is kept as it is. Returns
 * null when the day is not known (FHIR allows just "2019" or "2019-03").
 */
export function toUtcDate(value: string | undefined): IsoDate | null {
  if (!value) return null;
  if (DATE_ONLY.test(value)) return value;
  if (!value.includes("T")) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10);
}

/**
 * The calendar date exactly as written, with no time zone conversion. Use this for condition
 * dates only: the training pipeline took them straight from the date text. Stage 6 measured
 * the difference: converting to UTC moved 17% of index dates by a day.
 */
export function toWrittenDate(value: string | undefined): IsoDate | null {
  const date = value?.slice(0, 10) ?? "";
  return DATE_ONLY.test(date) ? date : null;
}

/** Calendar arithmetic in UTC, so clock changes cannot shift the day. */
export function addDays(date: IsoDate, days: number): IsoDate {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}
