import { expect, test } from "vitest";
import { SYNTHETIC_NOTICE } from "@/lib/site";

test("Vitest runs and the @/ alias resolves", () => {
  expect(SYNTHETIC_NOTICE).toBe(
    "Synthetic-data demonstration. Not for clinical use.",
  );
});
