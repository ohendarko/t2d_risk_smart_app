"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect } from "react";
import type { SmartClient } from "@/lib/smart/session";
import { useSession } from "@/lib/smart/useSession";

const ClientContext = createContext<SmartClient | null>(null);

/** Shows its children only to a signed-in clinician. Everyone else goes to the landing page. */
export function SessionGuard({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const router = useRouter();

  useEffect(() => {
    if (session.status === "signed-out") router.replace("/");
  }, [session.status, router]);

  if (session.status === "error") {
    return (
      <p role="alert">
        Could not check your sign-in. Reload the page to try again.
      </p>
    );
  }
  if (session.status !== "signed-in") {
    return <p role="status">Checking your sign-in…</p>;
  }
  return (
    <ClientContext.Provider value={session.client}>
      {children}
    </ClientContext.Provider>
  );
}

/** The FHIR client, for components inside SessionGuard. */
export function useSmartClient(): SmartClient {
  const client = useContext(ClientContext);
  if (!client) throw new Error("useSmartClient needs a SessionGuard above it");
  return client;
}
