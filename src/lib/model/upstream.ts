/** Server-side access to the model API. Import this from route handlers only. */
export const UPSTREAM_TIMEOUT_MS = 10_000;

/** MODEL_API_URL has no NEXT_PUBLIC_ prefix, so Next.js never sends it to the browser. */
export function modelApiUrl(path: "/predict" | "/model-info"): string | null {
  const base = process.env.MODEL_API_URL?.trim().replace(/\/+$/, "");
  return base ? base + path : null;
}

export function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === "TimeoutError";
}
