import type Client from "fhirclient/Client";
import { CLIENT_ID, fhirServerUrl, REDIRECT_PATH, SCOPES } from "./config";

export type SmartClient = Client;

/** The sessionStorage key under which fhirclient keeps the id of the current sign-in. */
const SMART_KEY = "SMART_KEY";

const SESSION_EVENT = "smart-session-change";

/**
 * fhirclient reads `window` as soon as it is used, so it must never load on the server.
 * A dynamic import inside browser-only functions guarantees that.
 */
async function loadFhir() {
  const { default: FHIR } = await import("fhirclient/browser");
  return FHIR;
}

interface StoredSession {
  tokenResponse?: { access_token?: string };
  /** Seconds since 1970. */
  expiresAt?: number;
}

function readJson(key: string): unknown {
  try {
    return JSON.parse(window.sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

/**
 * True only when a token was issued and has not expired. An abandoned sign-in also leaves
 * a session behind, but without a token, and fhirclient would treat it as usable.
 */
function hasLiveToken(): boolean {
  const key = readJson(SMART_KEY);
  if (typeof key !== "string") return false;
  const session = readJson(key) as StoredSession | null;
  if (!session?.tokenResponse?.access_token) return false;
  return !session.expiresAt || session.expiresAt * 1000 > Date.now();
}

/** Returns the ready FHIR client, or null when nobody is signed in. Safe on any page. */
export async function getClient(): Promise<SmartClient | null> {
  if (typeof window === "undefined" || !hasLiveToken()) return null;
  const FHIR = await loadFhir();
  return requireToken(await FHIR.oauth2.ready());
}

/**
 * When the server answers 401, fhirclient drops the token and would send any later request
 * without one. This makes later requests fail the same way instead, so an expired session
 * keeps asking for a new sign-in.
 */
export function requireToken(client: SmartClient): SmartClient {
  const send = client.request.bind(client);
  client.request = async (...args) => {
    if (!client.getState("tokenResponse.access_token")) {
      throw Object.assign(new Error("The session has expired."), { status: 401 });
    }
    return send(...args);
  };
  return client;
}

/**
 * Runs an action once even if it is called again while still in progress. React may run
 * an effect twice, and neither half of the sign-in can safely be repeated.
 */
function onceAtATime(action: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  return () =>
    (running ??= action().finally(() => {
      running = null;
    }));
}

/** Sends the browser to the sign-in page of the FHIR server. */
export const startSignIn = onceAtATime(async () => {
  const iss = fhirServerUrl();
  if (!iss) {
    throw new Error(
      "The FHIR server address is not configured (NEXT_PUBLIC_FHIR_ISS).",
    );
  }
  const FHIR = await loadFhir();
  await FHIR.oauth2.authorize({
    clientId: CLIENT_ID,
    iss,
    redirectUri: REDIRECT_PATH,
    scope: SCOPES,
    // Refuse to continue without PKCE rather than silently dropping it.
    pkceMode: "required",
    completeInTarget: true,
  });
});

/** Finishes sign-in on /callback by exchanging the one-time code for a token. */
export const completeSignIn = onceAtATime(async () => {
  const query = new URLSearchParams(window.location.search);
  if (!query.has("code") && !query.has("error") && !hasLiveToken()) {
    throw new Error(
      "No sign-in is in progress. This page only works on the way back from the FHIR server.",
    );
  }
  const FHIR = await loadFhir();
  await FHIR.oauth2.ready();
  if (!hasLiveToken()) {
    throw new Error("The FHIR server did not issue an access token.");
  }
  window.dispatchEvent(new Event(SESSION_EVENT));
});

/** Forgets the token and everything else fhirclient stored for this tab. */
export function clearSession(): void {
  const key = readJson(SMART_KEY);
  if (typeof key === "string") window.sessionStorage.removeItem(key);
  window.sessionStorage.removeItem(SMART_KEY);
}

export function signOut(): void {
  clearSession();
  // A full page load, not a client-side navigation: Next.js keeps recent pages alive in
  // memory, and patient details must not outlive the session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/");
}

export type Session =
  | { status: "loading" | "signed-out" | "error"; client: null }
  | { status: "signed-in"; client: SmartClient };

/**
 * Reports the sign-in state now, and again whenever sign-in completes. Every report is a
 * fresh check, so an earlier "signed out" or failed one never sticks. Returns a function
 * that stops watching.
 */
export function watchSession(report: (session: Session) => void): () => void {
  let active = true;
  const check = () =>
    getClient().then(
      (client) => {
        if (!active) return;
        report(
          client
            ? { status: "signed-in", client }
            : { status: "signed-out", client: null },
        );
      },
      () => active && report({ status: "error", client: null }),
    );
  check();
  window.addEventListener(SESSION_EVENT, check);
  return () => {
    active = false;
    window.removeEventListener(SESSION_EVENT, check);
  };
}
