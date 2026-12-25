import Link from "next/link";
import { ErrorPanel } from "@/components/ErrorPanel";

export const STEPS = ["Fetching records", "Building inputs", "Scoring"] as const;
export type StepIndex = 0 | 1 | 2;

export interface StepFailure {
  message: string;
  /** True when the session has expired, so trying again cannot work. */
  signInAgain: boolean;
}

/** The three steps of a prediction, with the state of each one in words. */
export function ProgressSteps({
  current,
  failure,
  onRetry,
}: {
  current: StepIndex;
  failure: StepFailure | null;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-4">
      <ol className="space-y-2">
        {STEPS.map((step, i) => {
          const isCurrent = i === current;
          let state = "Waiting";
          if (i < current) state = "Done";
          else if (isCurrent) state = failure ? "Failed" : "In progress";
          return (
            <li
              key={step}
              aria-current={isCurrent ? "step" : undefined}
              className={`flex gap-4 border-l-4 px-3 py-1 ${
                isCurrent
                  ? "border-sky-800 font-semibold"
                  : "border-slate-300 text-slate-700"
              }`}
            >
              <span className="w-40">{step}</span>
              <span>{state}</span>
            </li>
          );
        })}
      </ol>
      {failure && (
        <ErrorPanel title={`${STEPS[current]} failed`} message={failure.message}>
          {failure.signInAgain ? (
            <Link href="/launch" className="font-medium underline">
              Sign in again
            </Link>
          ) : (
            <button
              type="button"
              onClick={onRetry}
              className="rounded border border-red-800 bg-white px-3 py-1.5 font-medium hover:bg-red-100"
            >
              Try again
            </button>
          )}
        </ErrorPanel>
      )}
    </div>
  );
}
