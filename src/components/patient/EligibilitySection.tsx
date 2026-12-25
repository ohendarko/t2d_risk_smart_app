"use client";

import { useCallback } from "react";
import { FhirErrorPanel } from "@/components/FhirErrorPanel";
import { useSmartClient } from "@/components/SessionGuard";
import { useLoad } from "@/components/useLoad";
import { checkEligibility, type Eligibility } from "@/lib/features/eligibility";
import { fetchEligibilityRecords } from "@/lib/fhir/patient";
import type { Patient } from "@/lib/fhir/types";
import { PredictSection } from "./PredictSection";

export function EligibilitySection({
  patient,
  patientId,
}: {
  patient: Patient;
  patientId: string;
}) {
  const client = useSmartClient();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const { conditions, firstEncounterDate } = await fetchEligibilityRecords(
        client,
        patientId,
        signal,
      );
      return checkEligibility(patient, conditions, firstEncounterDate);
    },
    [client, patient, patientId],
  );
  const { state, retry } = useLoad(load);

  return (
    <>
      <section aria-labelledby="eligibility" className="space-y-4">
        <h2 id="eligibility" className="text-xl font-semibold">
          Does the model apply to this patient?
        </h2>
        {state.status === "loading" && (
          <p role="status">Checking diagnosis and history…</p>
        )}
        {state.status === "failed" && (
          <FhirErrorPanel
            title="Could not load the records needed for this check"
            error={state.error}
            onRetry={retry}
          />
        )}
        {state.status === "loaded" && <Rules eligibility={state.data} />}
      </section>
      {state.status === "loaded" && (
        <PredictSection
          patient={patient}
          patientId={patientId}
          eligibility={state.data}
        />
      )}
    </>
  );
}

function Rules({ eligibility }: { eligibility: Eligibility }) {
  return (
    <>
      <p>
        {eligibility.eligible
          ? "Yes. The patient meets the same rules as the patients the model was trained on."
          : "No. The model was trained only on patients who meet every rule below."}
      </p>
      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-300 bg-white">
        {eligibility.rules.map((rule) => (
          <li key={rule.id} className="flex gap-4 px-4 py-3">
            <span
              className={`w-20 shrink-0 font-semibold ${
                rule.passed ? "text-emerald-800" : "text-red-800"
              }`}
            >
              {rule.passed ? "✓ Met" : "✗ Not met"}
            </span>
            <span>
              <span className="block font-medium">{rule.label}</span>
              <span className="block text-sm text-slate-700">
                {rule.detail}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
