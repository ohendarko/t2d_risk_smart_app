import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { type ModelInfo, modelInfoSchema } from "@/lib/model/api";
import { isTimeout, modelApiUrl, UPSTREAM_TIMEOUT_MS } from "@/lib/model/upstream";

/** The model's version and holdout performance, refreshed at most once an hour. */
export async function GET(): Promise<Response> {
  // Wait for a real request. Otherwise `next build` would call the model API.
  await connection();
  const url = modelApiUrl("/model-info");
  if (!url) {
    return Response.json(
      { error: "The model address is not configured." },
      { status: 500 },
    );
  }
  try {
    return Response.json(await fetchModelInfo(url));
  } catch (error) {
    return Response.json(
      { error: "The model's details could not be loaded." },
      { status: isTimeout(error) ? 504 : 502 },
    );
  }
}

/** Only successful answers are cached: a thrown error is not stored. */
async function fetchModelInfo(url: string): Promise<ModelInfo> {
  "use cache";
  cacheLife("hours");
  const upstream = await fetch(url, {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!upstream.ok) throw new Error(`Status ${upstream.status}`);
  return modelInfoSchema.parse(await upstream.json());
}
