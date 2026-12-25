"use client";

import { useEffect, useRef } from "react";
import { useLoad } from "@/components/useLoad";
import { describeFeature } from "@/lib/display/features";
import { formatAuroc, formatRisk } from "@/lib/display/risk";
import type { BuiltFeatures } from "@/lib/features/build";
import { formatDate } from "@/lib/fhir/format";
import type { Prediction } from "@/lib/model/api";
import { getModelInfo } from "@/lib/model/client";
import { COHORT_BASE_RATE } from "@/lib/model/cohort";
import { FEATURE_NAMES } from "@/lib/model/schema";
import { SYNTHETIC_NOTICE } from "@/lib/site";

export interface Result {
  prediction: Prediction;
  built: BuiltFeatures;
  indexDate: string;
}

export function riskSentence(indexDate: string): string {
  return `Estimated risk of an emergency or inpatient visit in the 12 months after the type 2 diabetes diagnosis on ${formatDate(indexDate)}.`;
}

export function RiskResult({ result }: { result: Result }) {
  const { prediction, built, indexDate } = result;
  const card = useRef<HTMLElement>(null);

  // Bring the notice and the risk into view together. Keyboard focus stays on the button.
  useEffect(() => {
    card.current?.scrollIntoView({ block: "start" });
  }, []);

  return (
    <div className="space-y-8">
      <section
        ref={card}
        aria-labelledby="risk-heading"
        className="max-w-3xl space-y-5 rounded-lg border border-slate-300 bg-white p-6"
      >
        <p className="rounded border-l-4 border-amber-600 bg-amber-50 px-3 py-2 font-medium text-amber-950">
          {SYNTHETIC_NOTICE}
        </p>
        <div>
          <h3 id="risk-heading" className="text-5xl font-semibold">
            <span className="sr-only">Risk: </span>
            {formatRisk(prediction.risk)}
          </h3>
          <p className="mt-2 text-lg">{riskSentence(indexDate)}</p>
          <p className="mt-1 text-sm text-slate-700">
            This is an estimate as of the diagnosis date, not as of today.
          </p>
        </div>
        <Comparison risk={prediction.risk} />
        <ModelQuality version={prediction.model_version} />
      </section>
      <InputsTable built={built} />
    </div>
  );
}

/** Two bars on one fixed 0 to 100% scale, so patients can be compared fairly. */
function Comparison({ risk }: { risk: number }) {
  const bars = [
    { label: "This patient", value: risk, colour: "bg-sky-800" },
    {
      label: "All patients in the training cohort (base rate)",
      value: COHORT_BASE_RATE,
      colour: "bg-slate-500",
    },
  ];
  return (
    <div className="space-y-3">
      <h4 className="font-semibold">Compared with the training cohort</h4>
      {bars.map(({ label, value, colour }) => (
        <div key={label}>
          <p className="flex justify-between gap-4 text-sm">
            <span>{label}</span>
            <span className="font-semibold tabular-nums">
              {formatRisk(value)}
            </span>
          </p>
          {/* The numbers above say everything the bar does. */}
          <div aria-hidden="true" className="mt-1 h-3 rounded-r bg-slate-100">
            <div
              className={`h-full rounded-r ${colour}`}
              style={{ width: `${value * 100}%` }}
            />
          </div>
        </div>
      ))}
      <p
        aria-hidden="true"
        className="flex justify-between text-xs text-slate-600"
      >
        <span>0%</span>
        <span>100%</span>
      </p>
    </div>
  );
}

function ModelQuality({ version }: { version: string }) {
  const { state, retry } = useLoad(getModelInfo);
  return (
    <div className="space-y-1 border-t border-slate-200 pt-4 text-sm">
      <h4 className="font-semibold">About the model</h4>
      <p>Version {version}</p>
      {state.status === "loading" && (
        <p role="status">Loading the model&apos;s test results…</p>
      )}
      {state.status === "failed" && (
        <p role="alert" className="text-red-900">
          Could not load the model&apos;s test results.{" "}
          <button type="button" onClick={retry} className="underline">
            Retry
          </button>
        </p>
      )}
      {state.status === "loaded" && (
        <p>
          Holdout AUROC {formatAuroc(state.data.holdout)}, on{" "}
          {state.data.holdout.rows} synthetic patients. AUROC measures how well
          the model ranks patients: 0.5 is chance and 1.0 is perfect.
        </p>
      )}
    </div>
  );
}

function InputsTable({ built }: { built: BuiltFeatures }) {
  return (
    <section aria-labelledby="inputs-heading" className="space-y-3">
      <h3 id="inputs-heading" className="text-lg font-semibold">
        The 13 inputs behind this estimate
      </h3>
      <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
        <table className="w-full min-w-2xl text-left">
          <thead className="border-b border-slate-300 text-sm">
            <tr>
              <th scope="col" className="px-4 py-2">Input</th>
              <th scope="col" className="px-4 py-2">Value</th>
              <th scope="col" className="px-4 py-2">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {FEATURE_NAMES.map((name) => {
              const provenance = built.provenance[name];
              const row = describeFeature(name, built.features, provenance);
              return (
                <tr key={name} className="align-top">
                  <th scope="row" className="px-4 py-2 font-medium">
                    {row.label}
                  </th>
                  <td className="px-4 py-2">{row.value}</td>
                  <td className="px-4 py-2 text-sm text-slate-700">
                    {row.source}
                    {provenance.items.length > 1 && (
                      <details>
                        <summary className="cursor-pointer text-sky-900 underline">
                          Show records
                          <span className="sr-only"> for {row.label}</span>
                        </summary>
                        <ul className="mt-1 list-disc pl-5">
                          {provenance.items.map((item, i) => (
                            <li key={i}>
                              {item.label}, {formatDate(item.date)}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-slate-700">
        Conditions are counted by code and can include social findings, such as
        employment. FHIR does not record when a prescription ended, so active
        medications are partly inferred from renewals.
      </p>
    </section>
  );
}
