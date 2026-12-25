import Link from "next/link";
import { describeFhirError } from "@/lib/fhir/errors";
import { ErrorPanel } from "./ErrorPanel";

/** A failed FHIR request, with the action that can fix it. */
export function FhirErrorPanel({
  title,
  error,
  onRetry,
}: {
  title: string;
  error: unknown;
  onRetry: () => void;
}) {
  const { message, signInAgain } = describeFhirError(error);
  return (
    <ErrorPanel title={title} message={message}>
      {signInAgain ? (
        <Link href="/launch" className="font-medium underline">
          Sign in again
        </Link>
      ) : (
        <button
          type="button"
          onClick={onRetry}
          className="rounded border border-red-800 bg-white px-3 py-1.5 font-medium hover:bg-red-100"
        >
          Retry
        </button>
      )}
    </ErrorPanel>
  );
}
