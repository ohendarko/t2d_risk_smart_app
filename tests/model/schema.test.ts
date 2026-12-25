import { describe, expect, test } from "vitest";
import { FEATURE_NAMES, FeatureError, parseFeatures } from "@/lib/model/schema";

const valid = {
  age_at_index: 55,
  gender: "F",
  prior_ambulatory_2y: 4,
  prior_emergency_2y: 1,
  prior_inpatient_2y: 0,
  prior_urgentcare_2y: 1,
  prior_prediabetes: 1,
  active_conditions_at_index: 5,
  active_medications_at_index: 2,
  hba1c_latest: 7.9,
  bmi_latest: 31.2,
  sbp_latest: 138,
  egfr_latest: 82,
};

describe("featuresSchema matches docs/reference/app.py", () => {
  test("has 13 features and accepts a valid set", () => {
    expect(FEATURE_NAMES).toHaveLength(13);
    expect(parseFeatures(valid)).toEqual(valid);
  });
  test("labs may be null but must be present", () => {
    expect(parseFeatures({ ...valid, hba1c_latest: null }).hba1c_latest).toBe(
      null,
    );
    const without: Partial<typeof valid> = { ...valid };
    delete without.hba1c_latest;
    expect(() => parseFeatures(without)).toThrow(/hba1c_latest/);
  });
  test.each([
    ["age_at_index", 17],
    ["age_at_index", 121],
    ["age_at_index", 55.5],
    ["gender", "male"],
    ["prior_emergency_2y", -1],
    ["prior_prediabetes", 2],
    ["hba1c_latest", 2.9],
    ["hba1c_latest", 20.1],
    ["bmi_latest", 9.9],
    ["bmi_latest", 90.1],
    ["sbp_latest", 59],
    ["sbp_latest", 261],
    ["egfr_latest", -1],
    ["egfr_latest", 251],
  ])("%s = %s is refused by name", (field, value) => {
    expect(() => parseFeatures({ ...valid, [field]: value })).toThrow(field);
  });
  test("an extra field is refused, and its name and value are not repeated", () => {
    try {
      parseFeatures({ ...valid, patient_name: "Ann Bell" });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(FeatureError);
      expect((error as Error).message).not.toMatch(/patient_name|Ann Bell/);
    }
  });
});
