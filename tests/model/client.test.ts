import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getModelInfo, ModelError, predictRisk } from "@/lib/model/client";
import type { Features } from "@/lib/model/schema";
import sample from "../../docs/reference/predict_body.json";

const features = sample as Features;
const PREDICTION = { risk: 0.1658, model_version: "0.1.0", note: "n" };
const send = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal("fetch", send.mockReset()));
afterEach(() => vi.unstubAllGlobals());

describe("predictRisk", () => {
  test("posts the features to this app's own route", async () => {
    send.mockResolvedValue(Response.json(PREDICTION));
    expect(await predictRisk(features)).toEqual(PREDICTION);
    const [url, init] = send.mock.calls[0];
    expect(url).toBe("/api/predict");
    expect(JSON.parse(String(init?.body))).toEqual(sample);
  });

  test("an extra field stops the request before it leaves the browser", () => {
    const withName = { ...features, name: "Ann Bell" } as Features;
    expect(() => predictRisk(withName)).toThrow();
    expect(send).not.toHaveBeenCalled();
  });

  test("shows the server's message and the inputs it names", async () => {
    send.mockResolvedValue(
      Response.json(
        { error: "The model rejected the inputs.", fields: ["bmi_latest"] },
        { status: 502 },
      ),
    );
    await expect(predictRisk(features)).rejects.toThrow(
      "The model rejected the inputs. Inputs: bmi_latest.",
    );
  });

  test("a lost connection is explained", async () => {
    send.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(predictRisk(features)).rejects.toThrow(/Check your connection/);
  });

  test("an error page instead of JSON is still a readable error", async () => {
    send.mockResolvedValue(new Response("<html>", { status: 500 }));
    await expect(predictRisk(features)).rejects.toBeInstanceOf(ModelError);
  });

  test("a successful answer of the wrong shape is an error", async () => {
    send.mockResolvedValue(Response.json({ risk: "high" }));
    await expect(predictRisk(features)).rejects.toThrow(/unexpected answer/);
  });
});

test("getModelInfo reads /api/model-info", async () => {
  const info = {
    model_version: "0.1.0",
    chosen_model: "logistic_regression",
    holdout: { rows: 811, auroc: 0.6797, auroc_ci95: [0.6293, 0.73] },
  };
  send.mockResolvedValue(Response.json(info));
  expect(await getModelInfo()).toEqual(info);
  expect(send.mock.calls[0][0]).toBe("/api/model-info");
});
