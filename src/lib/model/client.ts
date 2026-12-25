import type { z } from "zod";
import {
  type ModelInfo,
  modelInfoSchema,
  type Prediction,
  predictionSchema,
  problemSchema,
} from "./api";
import { type Features, parseFeatures } from "./schema";

/** A failed call to this app's own API. The message is written for the clinician. */
export class ModelError extends Error {
  constructor(
    message: string,
    readonly fields: string[] = [],
  ) {
    super(fields.length ? `${message} Inputs: ${fields.join(", ")}.` : message);
    this.name = "ModelError";
  }
}

/** Sends the 13 features, and only those, to /api/predict. */
export function predictRisk(
  features: Features,
  signal?: AbortSignal,
): Promise<Prediction> {
  return call("/api/predict", predictionSchema, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // Checked here as well as on the server, so nothing extra even leaves the browser.
    body: JSON.stringify(parseFeatures(features)),
    signal,
  });
}

export function getModelInfo(signal?: AbortSignal): Promise<ModelInfo> {
  return call("/api/model-info", modelInfoSchema, { signal });
}

async function call<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit,
): Promise<T> {
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(path, init);
    body = await response.json().catch(() => null);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ModelError("The app could not be reached. Check your connection.");
  }
  if (!response.ok) {
    const problem = problemSchema.safeParse(body);
    throw problem.success
      ? new ModelError(problem.data.error, problem.data.fields)
      : new ModelError("The model could not answer.");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ModelError("The model gave an unexpected answer.");
  }
  return parsed.data;
}
