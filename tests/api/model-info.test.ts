import { afterEach, beforeEach, expect, test, vi } from "vitest";

const cacheLife = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ cacheLife }));
vi.mock("next/server", () => ({ connection: async () => {} }));

import { GET } from "@/app/api/model-info/route";

const INFO = {
  model_version: "0.1.0",
  chosen_model: "logistic_regression",
  holdout: { rows: 811, auroc: 0.6797, auroc_ci95: [0.6293, 0.73] },
};
const upstream = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("MODEL_API_URL", "https://model.test");
  vi.stubGlobal("fetch", upstream.mockReset());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("forwards the model's details, cached for an hour", async () => {
  upstream.mockResolvedValue(Response.json({ ...INFO, data_hash: "x" }));
  const response = await GET();
  expect(upstream.mock.calls[0][0]).toBe("https://model.test/model-info");
  expect(await response.json()).toEqual(INFO);
  expect(cacheLife).toHaveBeenCalledWith("hours");
});

test("a failure is a 502, not an empty answer", async () => {
  upstream.mockResolvedValue(new Response("", { status: 500 }));
  expect((await GET()).status).toBe(502);
});

test("a timeout is a 504", async () => {
  upstream.mockRejectedValue(new DOMException("slow", "TimeoutError"));
  expect((await GET()).status).toBe(504);
});
