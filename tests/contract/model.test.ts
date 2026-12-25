import { beforeAll, describe, expect, test } from "vitest";
import { POST } from "@/app/api/predict/route";
import { SYNTHETIC_NOTICE } from "@/lib/site";
import sample from "../../docs/reference/predict_body.json";

/**
 * Calls the REAL model through the route. Skipped unless RUN_CONTRACT=1, so ordinary test
 * runs and CI need no network. MODEL_API_URL comes from the environment or .env.local.
 */
describe.skipIf(process.env.RUN_CONTRACT !== "1")("the live model API", () => {
  beforeAll(() => {
    if (!process.env.MODEL_API_URL) process.loadEnvFile(".env.local");
  });

  test("scores the model repo's own sample request", { timeout: 45_000 }, async () => {
    const send = () =>
      POST(
        new Request("http://app.test/api/predict", {
          method: "POST",
          body: JSON.stringify(sample),
        }),
      );
    let response = await send();
    // After a quiet spell the model can take over 10 seconds to start. One retry covers it.
    if (response.status === 504) response = await send();

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(["model_version", "note", "risk"]);
    expect(body.risk).toBeGreaterThan(0);
    expect(body.risk).toBeLessThan(1);
    expect(body.note).toBe(SYNTHETIC_NOTICE);
  });
});
