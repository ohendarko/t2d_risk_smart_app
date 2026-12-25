import { z } from "zod";

const count = z.int().min(0);
const lab = (min: number, max: number) => z.number().min(min).max(max).nullable();

/**
 * The 13 model inputs, with the ranges from docs/reference/app.py. The object is strict:
 * any other field, such as a name or an id, is an error rather than being passed along.
 */
export const featuresSchema = z.strictObject({
  age_at_index: z.int().min(18).max(120),
  gender: z.enum(["M", "F"]),
  prior_ambulatory_2y: count,
  prior_emergency_2y: count,
  prior_inpatient_2y: count,
  prior_urgentcare_2y: count,
  prior_prediabetes: z.union([z.literal(0), z.literal(1)]),
  active_conditions_at_index: count,
  active_medications_at_index: count,
  hba1c_latest: lab(3, 20),
  bmi_latest: lab(10, 90),
  sbp_latest: lab(60, 260),
  egfr_latest: lab(0, 250),
});

export type Features = z.infer<typeof featuresSchema>;
export type FeatureName = keyof Features;

export const FEATURE_NAMES = Object.keys(featuresSchema.shape) as FeatureName[];

/** Thrown when a value cannot go to the model. The message names every affected feature. */
export class FeatureError extends Error {
  constructor(readonly fields: string[]) {
    super(
      `The model cannot use these inputs, because they are missing or outside the range it accepts: ${fields.join(", ")}.`,
    );
    this.name = "FeatureError";
  }
}

export function parseFeatures(candidate: unknown): Features {
  const result = featuresSchema.safeParse(candidate);
  if (result.success) return result.data;
  throw new FeatureError(invalidFields(result.error));
}

/** Field names only, never values: some of these messages reach the server's responses. */
export function invalidFields(error: z.ZodError): string[] {
  const names = error.issues.flatMap((issue) =>
    issue.code === "unrecognized_keys"
      ? ["(unexpected field)"]
      : [issue.path.join(".") || "(request body)"],
  );
  return [...new Set(names)];
}
