import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "@/app/api/predict/route";
import sample from "../../docs/reference/predict_body.json";

const PREDICTION = {
  risk: 0.1658,
  model_version: "0.1.0",
  note: "Synthetic-data demonstration. Not for clinical use.",
};
const upstream = vi.fn<typeof fetch>();
const logs = (["log", "info", "warn", "error"] as const).map((level) =>
  vi.spyOn(console, level),
);

const post = (body: unknown) =>
  POST(
    new Request("http://app.test/api/predict", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const answers = (status: number, body: unknown = {}) =>
  upstream.mockResolvedValue(Response.json(body, { status }));

beforeEach(() => {
  vi.stubEnv("MODEL_API_URL", "https://model.test/");
  vi.stubGlobal("fetch", upstream.mockReset());
  logs.forEach((log) => log.mockClear());
});
afterEach(() => {
  // Whatever happened, nothing about the request may be written to a log.
  logs.forEach((log) => expect(log).not.toHaveBeenCalled());
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("a valid request is forwarded with exactly the 13 features", async () => {
  answers(200, { ...PREDICTION, internal: "dropped" });
  const response = await post(sample);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual(PREDICTION);

  const [url, init] = upstream.mock.calls[0];
  expect(url).toBe("https://model.test/predict");
  expect(JSON.parse(String(init?.body))).toEqual(sample);
  expect(init?.headers).toEqual({ "content-type": "application/json" });
});

describe("requests that must never reach the model", () => {
  test.each([
    ["a name", { ...sample, patient_name: "Ann Bell" }],
    ["a patient id", { ...sample, patient_id: "abc-123" }],
    ["a nested FHIR resource", { ...sample, patient: { resourceType: "Patient" } }],
    ["a missing feature", { ...sample, gender: undefined }],
    ["text in place of a number", { ...sample, age_at_index: "55" }],
    ["a list", [sample]],
    ["nothing", null],
    ["broken JSON", "{"],
  ])("%s", async (_, body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
    expect(await response.text()).not.toMatch(/Ann Bell|abc-123|patient_name/);
  });
});

describe("model failures become readable errors", () => {
  test("422 -> 502, naming the inputs but not repeating their values", async () => {
    answers(422, {
      detail: [
        {
          type: "less_than_equal",
          loc: ["body", "hba1c_latest"],
          msg: "Input should be less than or equal to 20",
          input: 7.9,
        },
      ],
    });
    const response = await post(sample);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "The model rejected the inputs.",
      fields: ["hba1c_latest"],
    });
  });
  test("429 -> 503", async () => {
    answers(429);
    const response = await post(sample);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "The model is busy, try again shortly.",
    });
  });
  test("a timeout -> 504", async () => {
    upstream.mockRejectedValue(new DOMException("slow", "TimeoutError"));
    expect((await post(sample)).status).toBe(504);
  });
  test("500 -> 502", async () => {
    answers(500);
    expect((await post(sample)).status).toBe(502);
  });
  test("no connection -> 502", async () => {
    upstream.mockRejectedValue(new TypeError("fetch failed"));
    expect((await post(sample)).status).toBe(502);
  });
  test("an answer that is not a prediction -> 502", async () => {
    answers(200, { risk: 7 });
    expect((await post(sample)).status).toBe(502);
  });
  test("no model address -> 500, without calling anything", async () => {
    vi.stubEnv("MODEL_API_URL", "");
    expect((await post(sample)).status).toBe(500);
    expect(upstream).not.toHaveBeenCalled();
  });
});

test("the model call is given ten seconds", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  answers(200, PREDICTION);
  await post(sample);
  expect(timeout).toHaveBeenCalledWith(10_000);
  timeout.mockRestore();
});
