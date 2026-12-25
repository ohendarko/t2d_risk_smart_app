"use client";

import { useState } from "react";
import type { Eligibility } from "@/lib/features/eligibility";

export function PredictSection({ eligibility }: { eligibility: Eligibility }) {
  const [clicked, setClicked] = useState(false);
  const unmet = eligibility.rules.filter((rule) => !rule.passed);
  return (
    <section aria-labelledby="prediction" className="space-y-4">
      <h2 id="prediction" className="text-xl font-semibold">
        Risk prediction
      </h2>
      <button
        type="button"
        disabled={!eligibility.eligible}
        aria-describedby={eligibility.eligible ? undefined : "predict-blocked"}
        onClick={() => setClicked(true)}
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
      {clicked && <p role="status">Coming in Stage 5</p>}
    </section>
  );
}
