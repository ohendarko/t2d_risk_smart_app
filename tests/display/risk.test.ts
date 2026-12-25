import fs from "node:fs";
import { expect, test } from "vitest";
import { formatAuroc, formatRisk } from "@/lib/display/risk";
import { COHORT_BASE_RATE } from "@/lib/model/cohort";

test("formatRisk gives a percentage with one decimal", () => {
  expect(formatRisk(0.1658)).toBe("16.6%");
  expect(formatRisk(0.1)).toBe("10.0%");
  expect(formatRisk(0.0004)).toBe("0.0%");
  expect(formatRisk(1)).toBe("100.0%");
});

test("the base rate is the one in the model card", () => {
  const card = fs.readFileSync("docs/reference/model_card.md", "utf8");
  const stated = /within 365 days; ([\d.]+)% positive/.exec(card)?.[1];
  expect(formatRisk(COHORT_BASE_RATE)).toBe(`${stated}%`);
});

test("formatAuroc matches the model card's wording", () => {
  const card = fs.readFileSync("docs/reference/model_card.md", "utf8");
  const text = formatAuroc({
    rows: 811,
    auroc: 0.6797,
    auroc_ci95: [0.6293, 0.73],
  });
  expect(text).toBe("0.680 (95% CI 0.629 to 0.730)");
  expect(card).toContain(text);
});
