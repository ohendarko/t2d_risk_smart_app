import { displayName } from "@/lib/fhir/format";
import type { HumanName } from "@/lib/fhir/types";
import type { SmartClient } from "./session";

/** The signed-in clinician's name from fhirUser, or null if the server gives none. */
export async function getClinicianName(
  client: SmartClient,
): Promise<string | null> {
  if (!client.user.fhirUser) return null;
  const user = (await client.user.read()) as { name?: HumanName[] };
  return user.name?.length ? displayName(user) : null;
}
