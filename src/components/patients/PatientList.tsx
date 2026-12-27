"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FhirErrorPanel } from "@/components/FhirErrorPanel";
import { useSmartClient } from "@/components/SessionGuard";
import {
  hideBlankRecords,
  listSummary,
  readSearch,
  writeSearch,
} from "@/lib/display/patientList";
import {
  appendPatients,
  loadMore,
  type PatientPage,
  searchPatients,
} from "@/lib/fhir/patients";
import { rememberSearch } from "./lastSearch";
import { PatientCard } from "./PatientCard";

const DEBOUNCE_MS = 300;

/** What the server returned, blank records included, and which search it belongs to. */
type Results = { key: string } & (
  | { status: "loaded"; page: PatientPage }
  | { status: "failed"; error: unknown }
);

function updateAddress(term: string, t2dOnly: boolean) {
  const query = writeSearch({ term, t2dOnly });
  window.history.replaceState(null, "", query ? `?${query}` : "/patients");
}

export function PatientList() {
  const client = useSmartClient();
  const searchParams = useSearchParams();
  const { term: q, t2dOnly } = readSearch(searchParams);
  const term = q.trim();

  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState<Results | null>(null);
  const [more, setMore] = useState<"idle" | "loading" | { error: unknown }>(
    "idle",
  );

  const key = JSON.stringify([term, t2dOnly, attempt]);
  // Results for an earlier search must never appear under the current one.
  const current = results?.key === key ? results : null;
  const alreadyLoaded = current !== null;
  const { shown, hiddenCount } = hideBlankRecords(
    current?.status === "loaded" ? current.page.patients : [],
  );

  useEffect(() => {
    if (alreadyLoaded) return;
    const abort = new AbortController();
    searchPatients(client, { term, t2dOnly }, abort.signal).then(
      (page) => {
        if (abort.signal.aborted) return;
        setMore("idle");
        setResults({ key, status: "loaded", page });
      },
      (error: unknown) => {
        if (abort.signal.aborted) return;
        setResults({ key, status: "failed", error });
      },
    );
    return () => abort.abort();
  }, [alreadyLoaded, client, key, term, t2dOnly]);

  useEffect(() => {
    rememberSearch(searchParams.toString());
  }, [searchParams]);

  async function onLoadMore(nextUrl: string) {
    setMore("loading");
    try {
      const added = await loadMore(client, nextUrl);
      // Ignore the page if the clinician has started a different search meanwhile.
      setResults((now) =>
        now?.key === key && now.status === "loaded"
          ? {
              ...now,
              page: {
                patients: appendPatients(now.page.patients, added.patients),
                nextUrl: added.nextUrl,
              },
            }
          : now,
      );
      setMore("idle");
    } catch (error) {
      setMore({ error });
    }
  }

  return (
    <div className="space-y-6">
      <SearchForm q={q} t2dOnly={t2dOnly} />

      {current === null && <LoadingCards />}

      {current?.status === "failed" && (
        <FhirErrorPanel
          title="Could not load patients"
          error={current.error}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      )}

      {current?.status === "loaded" && (
        <>
          <p role="status" className="text-sm text-slate-700">
            {listSummary(
              { term, t2dOnly },
              {
                shownCount: shown.length,
                hiddenCount,
                hasMore: current.page.nextUrl !== null,
              },
            )}
          </p>
          <ul className="flex flex-wrap gap-4">
            {shown.map((patient) => (
              <li key={patient.id} className="w-full sm:w-64">
                <PatientCard patient={patient} />
              </li>
            ))}
          </ul>
          {typeof more === "object" && (
            <FhirErrorPanel
              title="Could not load more patients"
              error={more.error}
              onRetry={() =>
                current.page.nextUrl && onLoadMore(current.page.nextUrl)
              }
            />
          )}
          {current.page.nextUrl && typeof more !== "object" && (
            <button
              type="button"
              // aria-disabled keeps keyboard focus on the button while it loads.
              aria-disabled={more === "loading"}
              onClick={() =>
                more === "idle" &&
                current.page.nextUrl &&
                onLoadMore(current.page.nextUrl)
              }
              className="rounded border border-sky-800 bg-white px-4 py-2 font-medium text-sky-900 hover:bg-sky-50"
            >
              {more === "loading" ? "Loading more…" : "Load more"}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function SearchForm({ q, t2dOnly }: { q: string; t2dOnly: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const lastWritten = useRef(q);

  // If the URL changes for another reason (Back, or a link), show its search term. Our own
  // delayed writes are skipped, so they never overwrite what is being typed.
  useEffect(() => {
    if (q === lastWritten.current) return;
    lastWritten.current = q;
    if (input.current) input.current.value = q;
  }, [q]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function write(nextT2dOnly: boolean) {
    window.clearTimeout(timer.current);
    const value = input.current?.value ?? "";
    lastWritten.current = value.trim() ? value : "";
    updateAddress(value, nextT2dOnly);
  }

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        write(t2dOnly);
      }}
      className="flex flex-wrap items-end gap-x-6 gap-y-3"
    >
      <div className="w-full sm:w-80">
        <label htmlFor="patient-search" className="mb-1 block font-medium">
          Search by name
        </label>
        <input
          ref={input}
          id="patient-search"
          type="search"
          autoComplete="off"
          defaultValue={q}
          onChange={() => {
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(
              () => write(t2dOnly),
              DEBOUNCE_MS,
            );
          }}
          className="w-full rounded border border-slate-500 bg-white px-3 py-2"
        />
      </div>
      <label className="flex items-center gap-2 py-2 font-medium">
        <input
          type="checkbox"
          checked={t2dOnly}
          onChange={(event) => write(event.target.checked)}
          className="size-5 accent-sky-800"
        />
        Type 2 diabetes only
      </label>
    </form>
  );
}

function LoadingCards() {
  return (
    <div>
      <p role="status" className="text-sm text-slate-700">
        Loading patients…
      </p>
      <div aria-hidden="true" className="mt-6 flex flex-wrap gap-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div
            key={i}
            className="h-24 w-full animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none sm:w-64"
          />
        ))}
      </div>
    </div>
  );
}
