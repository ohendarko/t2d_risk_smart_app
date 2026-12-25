/**
 * The search the clinician came from, so "Back to patients" can restore it. Kept in memory
 * only: putting it in the patient page's URL would send the typed name to the app's server.
 */
let lastSearch = "";

export function rememberSearch(queryString: string): void {
  lastSearch = queryString;
}

export function patientsHref(): string {
  return lastSearch ? `/patients?${lastSearch}` : "/patients";
}
