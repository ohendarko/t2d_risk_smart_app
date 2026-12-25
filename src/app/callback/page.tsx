"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorPanel } from "@/components/ErrorPanel";
import { completeSignIn } from "@/lib/smart/session";

export default function CallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    completeSignIn().then(
      () => router.replace("/patients"),
      (reason: unknown) =>
        setError(reason instanceof Error ? reason.message : String(reason)),
    );
  }, [router]);

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">Completing sign-in</h1>
      {error ? (
        <ErrorPanel title="Sign-in did not complete" message={error}>
          <p>
            {/* A plain link: a full page load starts again with nothing left over. */}
            <a href="/launch" className="underline">
              Try signing in again
            </a>
          </p>
        </ErrorPanel>
      ) : (
        <p role="status">Checking your sign-in with the FHIR server…</p>
      )}
    </div>
  );
}
