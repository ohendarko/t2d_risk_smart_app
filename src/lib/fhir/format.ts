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
