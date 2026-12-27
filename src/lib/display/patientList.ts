import type { PatientSearch, PatientWithId } from "@/lib/fhir/patients";
import type { Patient } from "@/lib/fhir/types";

/**
 * The page address holds the search, so Back and Reload restore it. The diabetes filter is on
 * unless the address says t2d=0, because the risk model only applies to those patients.
 */
export function readSearch(params: Pick<URLSearchParams, "get">): PatientSearch {
  return { term: params.get("q") ?? "", t2dOnly: params.get("t2d") !== "0" };
}

/** The reverse of readSearch. The default search gives an empty string. */
export function writeSearch({ term, t2dOnly }: PatientSearch): string {
  const params = new URLSearchParams();
  if (term.trim()) params.set("q", term);
  if (!t2dOnly) params.set("t2d", "0");
  return params.toString();
}

/**
 * The public sandbox is open to writes and collects blank test Patients. A record with either
 * a name or a birth date could be somebody the clinician is looking for, so it stays visible.
 */
export function isBlankRecord({ name, birthDate }: Patient): boolean {
  const hasName = name?.some((n) =>
    [n.text, n.family, ...(n.given ?? [])].some((part) => part?.trim()),
  );
  return !hasName && !birthDate;
}

/** Hidden records are counted, never dropped silently: listSummary() reports them. */
export function hideBlankRecords(patients: PatientWithId[]): {
  shown: PatientWithId[];
  hiddenCount: number;
} {
  const shown = patients.filter((p) => !isBlankRecord(p));
  return { shown, hiddenCount: patients.length - shown.length };
}

/** The sentence above the list: what is shown, what is hidden and whether there is more. */
export function listSummary(
  { term, t2dOnly }: PatientSearch,
  list: { shownCount: number; hiddenCount: number; hasMore: boolean },
): string {
  const { shownCount, hiddenCount, hasMore } = list;
  const noun = shownCount === 1 ? "patient" : "patients";
  const who = t2dOnly ? `${noun} with type 2 diabetes` : noun;
  const match = term.trim() ? ` whose name matches “${term.trim()}”` : "";
  // "None were found" would be wrong while records are hidden or pages are still to come.
  const nothingFound = shownCount + hiddenCount === 0 && !hasMore;
  const sentences = [
    nothingFound
      ? `No ${who}${match} were found.`
      : `Showing ${shownCount} ${who}${match}.`,
  ];
  if (hiddenCount > 0) {
    sentences.push(
      hiddenCount === 1
        ? "1 test record without a name or birth date is hidden."
        : `${hiddenCount} test records without a name or birth date are hidden.`,
    );
  }
  if (hasMore) sentences.push("More are available.");
  return sentences.join(" ");
}
