import { z } from "zod";

/** What the model API sends back. Checked before anything reaches the screen. */
export const predictionSchema = z.object({
  risk: z.number().min(0).max(1),
  model_version: z.string(),
  note: z.string(),
});
export type Prediction = z.infer<typeof predictionSchema>;

/** The parts of /model-info this app shows. Other fields are dropped. */
export const modelInfoSchema = z.object({
  model_version: z.string(),
  chosen_model: z.string(),
  holdout: z.object({
    rows: z.number(),
    auroc: z.number(),
    auroc_ci95: z.tuple([z.number(), z.number()]),
  }),
});
export type ModelInfo = z.infer<typeof modelInfoSchema>;

/** Every error from this app's own API routes has this shape. */
export const problemSchema = z.object({
  error: z.string(),
  fields: z.array(z.string()).optional(),
});
export type Problem = z.infer<typeof problemSchema>;
