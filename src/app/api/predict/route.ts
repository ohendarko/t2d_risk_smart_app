import { z } from "zod";
import { type Prediction, predictionSchema, type Problem } from "@/lib/model/api";
import { FEATURE_NAMES, featuresSchema, invalidFields } from "@/lib/model/schema";
import { isTimeout, modelApiUrl, UPSTREAM_TIMEOUT_MS } from "@/lib/model/upstream";

/**
 * Checks the 13 features and forwards them to the model. Nothing else can get through:
 * the schema is strict, and only its parsed output is sent on. The body is never logged.
 *
 * With Cache Components on, route handlers always run on Node.js and POST is never cached,
 * and Next.js rejects the `runtime` and `dynamic` exports that used to say so.
 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problem(400, "The request was not valid JSON.");
  }

  const features = featuresSchema.safeParse(body);
  if (!features.success) {
    return problem(
      400,
      "The request must hold exactly the 13 model inputs.",
      invalidFields(features.error),
    );
  }

  const url = modelApiUrl("/predict");
  if (!url) return problem(500, "The model address is not configured.");

  try {
    const upstream = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(features.data),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      cache: "no-store",
    });
    if (upstream.status === 422) {
      return problem(
        502,
        "The model rejected the inputs.",
        rejectedFields(await upstream.json().catch(() => null)),
      );
    }
    if (upstream.status === 429) {
      return problem(503, "The model is busy, try again shortly.");
    }
    if (!upstream.ok) return problem(502, "The model could not answer.");
    return reply(200, predictionSchema.parse(await upstream.json()));
  } catch (error) {
    if (isTimeout(error)) {
      return problem(504, "The model took too long to answer. Try again.");
    }
    return problem(502, "The model could not be reached or gave an unexpected answer.");
  }
}

function reply(status: number, body: Prediction | Problem): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

function problem(status: number, error: string, fields?: string[]): Response {
  return reply(status, fields?.length ? { error, fields } : { error });
}

const validationErrorSchema = z.object({
  detail: z.array(z.object({ loc: z.array(z.union([z.string(), z.number()])) })),
});

/** FastAPI's 422 body repeats the values sent. Only known feature names are kept. */
function rejectedFields(body: unknown): string[] {
  const parsed = validationErrorSchema.safeParse(body);
  if (!parsed.success) return [];
  const named = new Set(parsed.data.detail.flatMap((d) => d.loc));
  return FEATURE_NAMES.filter((name) => named.has(name));
}
