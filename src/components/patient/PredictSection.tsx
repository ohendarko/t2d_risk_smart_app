"use client";

import { useState } from "react";
import { useSmartClient } from "@/components/SessionGuard";
import { buildFeatures } from "@/lib/features/build";
import type { Eligibility } from "@/lib/features/eligibility";
import { fetchRecord } from "@/lib/fhir/record";
import type { Patient } from "@/lib/fhir/types";
import { FeatureError, type Features } from "@/lib/model/schema";

type State =
  | { status: "idle" | "working" }
  | { status: "ready"; features: Features }
  | { status: "failed"; message: string };

export function PredictSection({
  patient,
  patientId,
  eligibility,
}: {
  patient: Patient;
  patientId: string;
  eligibility: Eligibility;
}) {
  const client = useSmartClient();
  const [state, setState] = useState<State>({ status: "idle" });
  const unmet = eligibility.rules.filter((rule) => !rule.passed);
  const { indexDate } = eligibility;

  async function predict(index: string) {
    setState({ status: "working" });
    try {
      const record = await fetchRecord(client, patientId, index);
      const { features } = buildFeatures(patient, record, index);
      setState({ status: "ready", features });
    } catch (error) {
      setState({
        status: "failed",
        message:
          error instanceof FeatureError
            ? error.message
            : "Could not load this patient's records.",
      });
    }
  }

  return (
    <section aria-labelledby="prediction" className="space-y-4">
      <h2 id="prediction" className="text-xl font-semibold">
        Risk prediction
      </h2>
      <button
        type="button"
        disabled={!eligibility.eligible || state.status === "working"}
        aria-describedby={eligibility.eligible ? undefined : "predict-blocked"}
        onClick={() => indexDate && predict(indexDate)}
        className="rounded bg-sky-800 px-5 py-3 font-medium text-white hover:bg-sky-900 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-700"
      >
        Predict risk
      </button>
      {!eligibility.eligible && (
        <div id="predict-blocked">
          <p>Not available, because the model does not apply:</p>
          <ul className="list-disc pl-6">
            {unmet.map((rule) => (
              <li key={rule.id}>{rule.detail}</li>
            ))}
          </ul>
        </div>
      )}
      {state.status === "working" && <p role="status">Building inputs…</p>}
      {state.status === "failed" && <p role="alert">{state.message}</p>}
      {state.status === "ready" && (
        <div role="status">
          <p className="font-medium">Inputs ready</p>
          <ul>
            {Object.entries(state.features).map(([name, value]) => (
              <li key={name}>
                {name}: {value ?? "not measured"}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
