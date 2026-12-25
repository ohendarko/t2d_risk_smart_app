"use client";

import { useEffect, useState } from "react";
import { getClient, onSessionChange, type SmartClient } from "./session";

export type Session =
  | { status: "loading" | "signed-out" | "error"; client: null }
  | { status: "signed-in"; client: SmartClient };

/** The current sign-in state. Re-checked when a page is shown again and after sign-in. */
export function useSession(): Session {
  const [session, setSession] = useState<Session>({
    status: "loading",
    client: null,
  });

  useEffect(() => {
    let active = true;
    const check = () =>
      getClient().then(
        (client) => {
          if (!active) return;
          setSession(
            client
              ? { status: "signed-in", client }
              : { status: "signed-out", client: null },
          );
        },
        () => active && setSession({ status: "error", client: null }),
      );
    check();
    const stopListening = onSessionChange(check);
    return () => {
      active = false;
      stopListening();
    };
  }, []);

  return session;
}
