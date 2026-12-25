"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useSmartClient } from "@/components/SessionGuard";
import { formatRisk } from "@/lib/display/risk";
import { buildFeatures } from "@/lib/features/build";
import type { Eligibility } from "@/lib/features/eligibility";
import { describeFhirError } from "@/lib/fhir/errors";
import { fetchRecord } from "@/lib/fhir/record";
import type { Patient } from "@/lib/fhir/types";
import { ModelError, predictRisk } from "@/lib/model/client";
import { FeatureError } from "@/lib/model/schema";
import {
  ProgressSteps,
  type StepFailure,
  type StepIndex,
  STEPS,
} from "./ProgressSteps";
import { type Result, RiskResult, riskSentence } from "./RiskResult";

type State =
  | { status: "idle" }
  | { status: "running"; step: StepIndex }
  | { status: "failed"; step: StepIndex; failure: StepFailure }
  | { status: "done"; result: Result };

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
  // The result lives here and nowhere else: not in storage, the URL or a log.
  const [state, setState] = useState<State>({ status: "idle" });
  const running = useRef<AbortController | null>(null);

  // Next.js keeps a page's state when you navigate away and restores it when you return.
  // A risk must not reappear like that, so leaving the page clears it.
  useLayoutEffect(
    () => () => {
      running.current?.abort();
      setState({ status: "idle" });
    },
    [],
  );

  async function predict(indexDate: string) {
    running.current?.abort();
    const abort = new AbortController();
    running.current = abort;
    const { signal } = abort;
    let step: StepIndex = 0;
    const show = (next: State) => {
      if (!signal.aborted) setState(next);
    };
    try {
      show({ status: "running", step });
      const record = await fetchRecord(client, patientId, indexDate, signal);
      step = 1;
      show({ status: "running", step });
      const built = buildFeatures(patient, record, indexDate);
      step = 2;
      show({ status: "running", step });
      const prediction = await predictRisk(built.features, signal);
      show({ status: "done", result: { prediction, built, indexDate } });
    } catch (error) {
      show({ status: "failed", step, failure: describeFailure(step, error) });
    }
  }

  const { eligible, indexDate, rules } = eligibility;
  const isRunning = state.status === "running";
  const start = () => {
    if (indexDate && !isRunning) predict(indexDate);
  };

  return (
    <section aria-labelledby="prediction" className="space-y-6">
      <h2 id="prediction" className="text-xl font-semibold">
        Risk prediction
      </h2>
      <button
        type="button"
        disabled={!eligible}
        // Not `disabled` while running: that would drop keyboard focus.
        aria-disabled={isRunning || undefined}
        aria-describedby={eligible ? undefined : "predict-blocked"}
        onClick={start}
        className="rounded bg-sky-800 px-5 py-3 font-medium text-white hover:bg-sky-900 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-700"
      >
        Predict risk
      </button>
      {!eligible && (
        <div id="predict-blocked">
          <p>Not available, because the model does not apply:</p>
          <ul className="list-disc pl-6">
            {rules
              .filter((rule) => !rule.passed)
              .map((rule) => (
                <li key={rule.id}>{rule.detail}</li>
              ))}
          </ul>
        </div>
      )}

      {/* Always present, so screen readers announce each change of text. */}
      <p aria-live="polite" className="sr-only">
        {announcement(state)}
      </p>
      {(state.status === "running" || state.status === "failed") && (
        <ProgressSteps
          current={state.step}
          failure={state.status === "failed" ? state.failure : null}
          onRetry={start}
        />
      )}
      {state.status === "done" && <RiskResult result={state.result} />}
    </section>
  );
}

function announcement(state: State): string {
  if (state.status === "running") return `${STEPS[state.step]}…`;
  if (state.status === "done") {
    const { prediction, indexDate } = state.result;
    return `${formatRisk(prediction.risk)}. ${riskSentence(indexDate)}`;
  }
  return ""; // A failure is announced by its own alert.
}

/** Each step fails in its own way, and says what the clinician can do about it. */
function describeFailure(step: StepIndex, error: unknown): StepFailure {
  if (error instanceof FeatureError || error instanceof ModelError) {
    return { message: error.message, signInAgain: false };
  }
  if (step === 0) return describeFhirError(error);
  return {
    message:
      step === 1
        ? "This patient's records could not be turned into inputs."
        : "The model could not answer.",
    signInAgain: false,
  };
}
