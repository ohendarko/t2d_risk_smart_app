"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ErrorPanel } from "@/components/ErrorPanel";
import { startSignIn } from "@/lib/smart/session";

export default function LaunchPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    startSignIn().catch((reason: unknown) =>
      setError(reason instanceof Error ? reason.message : String(reason)),
    );
  }, []);

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      {error ? (
        <ErrorPanel title="Could not start sign-in" message={error}>
          <Link href="/" className="underline">
            Back to the home page
          </Link>
        </ErrorPanel>
      ) : (
        <p role="status">Taking you to the FHIR server to sign in…</p>
      )}
    </div>
  );
}
