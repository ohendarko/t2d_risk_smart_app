import { describe, expect, test } from "vitest";
import { describeFeature, NOT_MEASURED } from "@/lib/display/features";
import { buildFeatures } from "@/lib/features/build";
import type { PatientRecord } from "@/lib/fhir/record";
import { FEATURE_NAMES, type FeatureName } from "@/lib/model/schema";
import { condition, INDEX, lab, patient, record, visit } from "../fixtures/fhir";

const describeFor = (name: FeatureName, parts: Partial<PatientRecord> = {}) => {
  const { features, provenance } = buildFeatures(patient, record(parts), INDEX);
  return describeFeature(name, features, provenance[name]);
};

test("a lab shows its value, unit, resource type and date", () => {
  const observations = [lab("4548-4", "2015-02-12T10:00:00Z", 8.1)];
  expect(describeFor("hba1c_latest", { observations })).toEqual({
    label: "Latest HbA1c",
    value: "8.1%",
    source: "Observation, 12 February 2015",
  });
});

test.each([
  ["bmi_latest", "39156-5", 31.2, "31.2 kg/m²"],
  ["sbp_latest", "8480-6", 138, "138 mmHg"],
  ["egfr_latest", "33914-3", 82, "82 mL/min/1.73 m²"],
] as const)("%s has its unit", (name, code, value, expected) => {
  const observations = [lab(code, "2015-02-12", value)];
  expect(describeFor(name, { observations }).value).toBe(expected);
});

test("a missing lab says so in words", () => {
  for (const name of [
    "hba1c_latest",
    "bmi_latest",
    "sbp_latest",
    "egfr_latest",
  ] as const) {
    expect(describeFor(name)).toMatchObject({
      value: NOT_MEASURED,
      source: "No matching Observation records",
    });
  }
  expect(NOT_MEASURED).toBe("Not measured in the 3 years before diagnosis");
});

describe("counts", () => {
  test("every visit count names its two-year window", () => {
    for (const name of FEATURE_NAMES.filter((n) => n.endsWith("_2y"))) {
      expect(describeFor(name).label).toMatch(/in the 2 years before diagnosis$/);
    }
  });
  test("zero is shown as 0, not as missing", () => {
    expect(describeFor("prior_emergency_2y")).toMatchObject({
      value: "0",
      source: "No matching Encounter records",
    });
  });
  test("several records show how many and the latest date", () => {
    const encounters = [visit("2015-03-01"), visit("2014-03-01")];
    expect(describeFor("prior_emergency_2y", { encounters })).toMatchObject({
      value: "2",
      source: "2 Encounter records, latest 1 March 2015",
    });
  });
});

test("age, gender and prediabetes read as plain words", () => {
  expect(describeFor("age_at_index")).toMatchObject({
    value: "55 years",
    source: "Patient record, born 15 January 1960",
  });
  expect(describeFor("gender").value).toBe("Female");
  expect(describeFor("prior_prediabetes").value).toBe("No");
  const conditions = [condition("714628002", "2012-03-03")];
  expect(describeFor("prior_prediabetes", { conditions })).toMatchObject({
    value: "Yes",
    source: "Condition, 3 March 2012",
  });
});

test("no label judges the patient", () => {
  for (const name of FEATURE_NAMES) {
    expect(describeFor(name).label).not.toMatch(/\b(low|medium|high|poor)\b/i);
  }
});
