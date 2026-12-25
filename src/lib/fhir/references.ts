import type { Reference } from "./types";

/** "Encounter/123" on a server, or "urn:uuid:123" inside a bundle, gives "123". */
export function referencedId(reference: Reference | undefined): string | null {
  return reference?.reference?.split(/[/:]/).pop() || null;
}
