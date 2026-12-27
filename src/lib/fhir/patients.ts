import type { SmartClient } from "@/lib/smart/session";
import { anyOf, SNOMED, T2D_CODE } from "./codes";
import {
  FilterNotSupportedError,
  statusOf,
  UnexpectedAnswerError,
} from "./errors";
import type { Bundle, Patient } from "./types";

export const PAGE_SIZE = 24;

/** How often one page is asked for before giving up with an error. */
const MAX_REQUESTS = 3;

export interface PatientSearch {
  term: string;
  t2dOnly: boolean;
}

export interface PatientPage {
  patients: PatientWithId[];
  nextUrl: string | null;
}

export type PatientWithId = Patient & { id: string };

/** The part of fhirclient these searches use, so tests can pass a simple stand-in. */
export type FhirRequester = Pick<SmartClient, "request">;

/** The search runs on the FHIR server; the browser never downloads the whole list. */
export function patientSearchUrl({ term, t2dOnly }: PatientSearch): string {
  const params = new URLSearchParams({
    _count: String(PAGE_SIZE),
    // By surname. The sandbox puts records without one last, so blank test records do not
    // fill the first pages.
    _sort: "family",
  });
  // "name" matches the start of any name part, so "smi" finds Smith.
  if (term.trim()) params.set("name", term.trim());
  // Reverse chaining: only patients that some matching Condition points to.
  if (t2dOnly) {
    params.set("_has:Condition:patient:code", anyOf(SNOMED, T2D_CODE));
  }
  return `Patient?${params}`;
}

export async function searchPatients(
  client: FhirRequester,
  search: PatientSearch,
  signal?: AbortSignal,
): Promise<PatientPage> {
  try {
    return await fetchPage(client, patientSearchUrl(search), signal);
  } catch (error) {
    // Servers answer an unsupported search parameter with one of these.
    if (search.t2dOnly && [400, 404, 422, 501].includes(statusOf(error) ?? 0)) {
      throw new FilterNotSupportedError();
    }
    throw error;
  }
}

/** Follows the server's own "next" link. The app never builds page URLs itself. */
export function loadMore(
  client: FhirRequester,
  nextUrl: string,
  signal?: AbortSignal,
): Promise<PatientPage> {
  return fetchPage(client, nextUrl, signal);
}

/**
 * Fetches one page. "No patients" is only believed when the server gives an empty list, no
 * further pages and no count that says otherwise. A successful answer can also be an error
 * document, or an empty page while the server is still searching; those are asked again.
 */
async function fetchPage(
  client: FhirRequester,
  url: string,
  signal?: AbortSignal,
): Promise<PatientPage> {
  for (let asked = 0; asked < MAX_REQUESTS; asked++) {
    const bundle = await client.request<Bundle<Patient> | null>({ url, signal });
    if (bundle?.resourceType !== "Bundle") continue;
    const patients = (bundle.entry ?? [])
      .map((entry) => entry.resource)
      .filter(
        (r): r is PatientWithId =>
          r?.resourceType === "Patient" && Boolean(r.id),
      );
    const nextUrl =
      bundle.link?.find((link) => link.relation === "next")?.url ?? null;
    if (patients.length > 0 || (!nextUrl && !bundle.total)) {
      return { patients, nextUrl };
    }
    url = nextUrl ?? url;
  }
  throw new UnexpectedAnswerError();
}

/** Adds a page to the list, skipping anyone already shown. */
export function appendPatients(
  shown: PatientWithId[],
  added: PatientWithId[],
): PatientWithId[] {
  const ids = new Set(shown.map((p) => p.id));
  return [...shown, ...added.filter((p) => !ids.has(p.id))];
}
