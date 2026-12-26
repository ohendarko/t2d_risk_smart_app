"use client";

import { useEffect, useState } from "react";
import { type Session, watchSession } from "./session";

/** The current sign-in state. Re-checked when a page is shown again and after sign-in. */
export function useSession(): Session {
  const [session, setSession] = useState<Session>({
    status: "loading",
    client: null,
  });

  useEffect(() => watchSession(setSession), []);

  return session;
}
