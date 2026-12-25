import type { HumanName } from "./types";

export const NO_NAME = "Name not recorded";

/** Prefers the official name, then the first one listed. Prefixes such as "Mr." are left out. */
export function displayName(person: { name?: HumanName[] }): string {
  const name =
    person.name?.find((n) => n.use === "official") ?? person.name?.[0];
  if (!name) return NO_NAME;
  const parts = [...(name.given ?? []), name.family]
    .map((part) => part?.trim())
    .filter(Boolean);
  return parts.join(" ") || name.text?.trim() || NO_NAME;
}

const FULL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Whole years between two YYYY-MM-DD dates, or null if either is missing or incomplete
 * (FHIR allows a birth date of just "1950").
 *
 * This is also the model's age_at_index, so it follows Athena's date_diff('year', ...).
 * Someone born on 29 February turns a year older on 28 February in a non-leap year.
 */
export function ageOn(
  birthDate: string | undefined,
  onDate: string,
): number | null {
  const birth = FULL_DATE.exec(birthDate ?? "")?.slice(1).map(Number);
  const on = FULL_DATE.exec(onDate)?.slice(1).map(Number);
  if (!birth || !on) return null;
  const [birthYear, birthMonth] = birth;
  const [year, month, day] = on;
  const isLeap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
  const birthDay =
    birthMonth === 2 && birth[2] === 29 && !isLeap ? 28 : birth[2];
  const hadBirthday =
    month > birthMonth || (month === birthMonth && day >= birthDay);
  const age = year - birthYear - (hadBirthday ? 0 : 1);
  return age >= 0 ? age : null;
}

export function genderLabel(gender: string | undefined): string {
  switch (gender) {
    case "male":
      return "Male";
    case "female":
      return "Female";
    case "other":
      return "Other";
    default:
      return "Gender not recorded";
  }
}

/** "2019-03-03" -> "3 March 2019". An incomplete date is shown as the server sent it. */
export function formatDate(date: string | undefined): string {
  if (!date) return "not recorded";
  if (!FULL_DATE.test(date)) return date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** Today's date where the clinician is, as YYYY-MM-DD. */
export function today(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
