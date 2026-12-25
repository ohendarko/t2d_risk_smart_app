"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/site";
import { getClinicianName } from "@/lib/smart/clinician";
import { type SmartClient, signOut } from "@/lib/smart/session";
import { useSession } from "@/lib/smart/useSession";

export function SiteHeader() {
  const session = useSession();
  return (
    <header className="border-b border-slate-300 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link
          href={session.status === "signed-in" ? "/patients" : "/"}
          className="text-lg font-semibold text-slate-900"
        >
          {APP_NAME}
        </Link>
        {session.status === "signed-in" && (
          <div className="flex flex-wrap items-center gap-4">
            <Clinician client={session.client} />
            <button
              type="button"
              onClick={signOut}
              className="rounded border border-slate-500 px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
            >
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

function Clinician({ client }: { client: SmartClient }) {
  const [text, setText] = useState("Loading clinician…");

  useEffect(() => {
    let active = true;
    getClinicianName(client).then(
      (name) =>
        active &&
        setText(name ? `Signed in as ${name}` : "Signed in (no name recorded)"),
      () => active && setText("Signed in (could not load name)"),
    );
    return () => {
      active = false;
    };
  }, [client]);

  return <span className="text-sm text-slate-700">{text}</span>;
}
