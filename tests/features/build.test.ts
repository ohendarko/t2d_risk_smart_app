import { describe, expect, test } from "vitest";
import { buildFeatures } from "@/lib/features/build";
import { addDays } from "@/lib/features/dates";
import type { PatientRecord } from "@/lib/fhir/record";
import type { Patient } from "@/lib/fhir/types";
import { FEATURE_NAMES } from "@/lib/model/schema";
import {
  bpPanel,
  condition,
  INDEX,
  lab,
  medication,
  patient,
  record,
  visit,
} from "../fixtures/fhir";

const build = (parts: Partial<PatientRecord> = {}, who: Patient = patient) =>
  buildFeatures(who, record(parts), INDEX);
const features = (parts?: Partial<PatientRecord>, who?: Patient) =>
  build(parts, who).features;

const PREDIABETES = "714628002";
const dayBefore = addDays(INDEX, -1);
const dayAfter = addDays(INDEX, 1);

test("an empty record gives exactly the 13 model keys, with zeros and nulls", () => {
  expect(features()).toEqual({
    age_at_index: 55,
    gender: "F",
    prior_ambulatory_2y: 0,
    prior_emergency_2y: 0,
    prior_inpatient_2y: 0,
    prior_urgentcare_2y: 0,
    prior_prediabetes: 0,
    active_conditions_at_index: 0,
    active_medications_at_index: 0,
    hba1c_latest: null,
    bmi_latest: null,
    sbp_latest: null,
    egfr_latest: null,
  });
  expect(Object.keys(build().provenance).sort()).toEqual(
    [...FEATURE_NAMES].sort(),
  );
});

describe("age and gender", () => {
  test("age is whole years at the index date", () => {
    expect(
      features({}, { ...patient, birthDate: "1960-06-02" }).age_at_index,
    ).toBe(54);
    expect(
      features({}, { ...patient, birthDate: "1960-06-01" }).age_at_index,
    ).toBe(55);
  });
  test("male becomes M and female becomes F", () => {
    expect(features({}, { ...patient, gender: "male" }).gender).toBe("M");
    expect(features({}, { ...patient, gender: "female" }).gender).toBe("F");
  });
  test("a gender the model does not know is an error that names it", () => {
    expect(() => features({}, { ...patient, gender: "other" })).toThrow(
      /gender/,
    );
  });
  test("a missing birth date is an error that names the age", () => {
    expect(() => features({}, { ...patient, birthDate: undefined })).toThrow(
      /age_at_index/,
    );
  });
});

describe("visits in the two years before the index date", () => {
  const emergencies = (...starts: string[]) =>
    features({ encounters: starts.map((s) => visit(s)) }).prior_emergency_2y;

  test("day -730 counts and day -731 does not", () => {
    expect(emergencies(addDays(INDEX, -730))).toBe(1);
    expect(emergencies(addDays(INDEX, -731))).toBe(0);
  });
  test("the day before counts; the index day and later do not", () => {
    expect(emergencies(dayBefore)).toBe(1);
    expect(emergencies(INDEX)).toBe(0);
    expect(emergencies(dayAfter)).toBe(0);
  });
  test("days are UTC days", () => {
    // 22:00 on 31 May in Boston is already 1 June, the index day, in UTC.
    expect(emergencies("2015-05-31T22:00:00-04:00")).toBe(0);
    expect(emergencies("2015-05-31T18:00:00-04:00")).toBe(1);
  });
  test("each visit counts, even two on one day", () => {
    expect(emergencies("2015-01-01T08:00:00Z", "2015-01-01T20:00:00Z")).toBe(2);
  });
  test("a check-up counts as ambulatory only if no lab was taken at it", () => {
    const checkUp = visit("2015-01-01", "AMB", "185349003", { id: "v1" });
    const at = (reference: string) =>
      features({
        encounters: [checkUp],
        observations: [
          lab("4548-4", "2015-01-01", 6, { encounter: { reference } }),
        ],
      }).prior_ambulatory_2y;
    expect(at("Encounter/v1")).toBe(0);
    expect(at("urn:uuid:v1")).toBe(0);
    expect(at("Encounter/another")).toBe(1);
  });
  test("a visit with no date is left out", () => {
    expect(
      features({ encounters: [{ resourceType: "Encounter", class: { code: "EMER" } }] })
        .prior_emergency_2y,
    ).toBe(0);
  });
});

describe("conditions", () => {
  test("prediabetes counts before the index date but not on it", () => {
    const at = (onset: string) =>
      features({ conditions: [condition(PREDIABETES, onset)] })
        .prior_prediabetes;
    expect(at(dayBefore)).toBe(1);
    expect(at(INDEX)).toBe(0);
  });
  test("prediabetes that has since resolved still counts as prior", () => {
    const result = features({
      conditions: [condition(PREDIABETES, "2010-01-01", "2012-01-01")],
    });
    expect(result.prior_prediabetes).toBe(1);
    expect(result.active_conditions_at_index).toBe(0);
  });
  test.each([
    ["never resolved", undefined, 1],
    ["resolved the day before the index date", dayBefore, 0],
    ["resolved on the index date", INDEX, 1],
    ["resolved after the index date", dayAfter, 1],
  ])("a condition %s", (_, resolved, expected) => {
    expect(
      features({ conditions: [condition("59621000", "2010-01-01", resolved)] })
        .active_conditions_at_index,
    ).toBe(expected);
  });
  test("condition dates are used as written, not converted to UTC", () => {
    // 22:00 on 31 May in Boston. In UTC this would be 1 June, the index date.
    const lateEvening = condition(PREDIABETES, "2015-05-31T22:00:00-04:00");
    expect(features({ conditions: [lateEvening] }).prior_prediabetes).toBe(1);
  });
  test("a condition starting on the index date is not active before it", () => {
    expect(
      features({ conditions: [condition("44054006", INDEX)] })
        .active_conditions_at_index,
    ).toBe(0);
  });
  test("repeat entries of one code count once", () => {
    expect(
      features({
        conditions: [
          condition("59621000", "2010-01-01"),
          condition("59621000", "2012-01-01"),
          condition("162864005", "2012-01-01"),
        ],
      }).active_conditions_at_index,
    ).toBe(2);
  });
});

describe("medications", () => {
  test("started before the index date counts; started on it does not", () => {
    const at = (start: string) =>
      features({ medications: [medication("860975", start)] })
        .active_medications_at_index;
    expect(at(dayBefore)).toBe(1);
    expect(at(INDEX)).toBe(0);
  });
  test("an ended prescription with no renewal is over", () => {
    expect(
      features({ medications: [medication("860975", dayBefore, "completed")] })
        .active_medications_at_index,
    ).toBe(0);
  });
  describe("a drug renewed on or after the index date was being taken on it", () => {
    const renewed = (previous: string, next: string, status = "completed") =>
      features({
        medications: [
          medication("860975", previous, status),
          medication("860975", next, status),
        ],
      }).active_medications_at_index;

    test("if the prescription before was within 400 days", () => {
      expect(renewed(addDays(INDEX, -400), dayAfter)).toBe(1);
      expect(renewed(addDays(INDEX, -401), dayAfter)).toBe(0);
    });
    test("a renewal on the index date itself counts", () => {
      expect(renewed(dayBefore, INDEX)).toBe(1);
    });
    test("FHIR servers may say stopped instead of completed", () => {
      expect(renewed(dayBefore, dayAfter, "stopped")).toBe(1);
    });
    test("prescriptions entered in error are ignored", () => {
      expect(renewed(dayBefore, dayAfter, "entered-in-error")).toBe(0);
    });
    test("a drug first prescribed after the index date does not count", () => {
      expect(renewed(dayAfter, addDays(INDEX, 300))).toBe(0);
    });
  });
  test("repeat prescriptions of one drug count once", () => {
    expect(
      features({
        medications: [
          medication("860975", "2014-01-01"),
          medication("860975", "2015-01-01"),
          medication("314076", "2015-01-01"),
        ],
      }).active_medications_at_index,
    ).toBe(2);
  });
});

describe("labs in the three years up to and including the index date", () => {
  const hba1c = (...observations: ReturnType<typeof lab>[]) =>
    features({ observations }).hba1c_latest;

  test("day -1095 counts and day -1096 does not", () => {
    expect(hba1c(lab("4548-4", addDays(INDEX, -1095), 6.1))).toBe(6.1);
    expect(hba1c(lab("4548-4", addDays(INDEX, -1096), 6.1))).toBeNull();
  });
  test("the index day counts, unlike for visits, and the day after does not", () => {
    expect(hba1c(lab("4548-4", `${INDEX}T15:00:00Z`, 7.2))).toBe(7.2);
    expect(hba1c(lab("4548-4", dayAfter, 7.2))).toBeNull();
  });
  test("the latest value wins, whatever the order and time zone", () => {
    expect(
      hba1c(
        lab("4548-4", "2015-03-01T10:00:00Z", 6.8),
        lab("4548-4", "2015-03-01T09:00:00-05:00", 7.0), // 14:00 UTC
        lab("4548-4", "2014-03-01T10:00:00Z", 6.2),
      ),
    ).toBe(7.0);
  });
  test("a later result with no number does not hide an earlier one", () => {
    expect(
      hba1c(lab("4548-4", "2015-01-01", 6.5), lab("4548-4", "2015-02-01")),
    ).toBe(6.5);
  });
  test("values are rounded half up to one decimal, as in the training data", () => {
    expect(hba1c(lab("4548-4", "2015-01-01", 7.003057689925757))).toBe(7);
    expect(hba1c(lab("4548-4", "2015-01-01", 6.65))).toBe(6.7);
    expect(hba1c(lab("4548-4", "2015-01-01", 10.15))).toBe(10.2);
  });
  test("each code fills its own feature", () => {
    expect(
      features({
        observations: [
          lab("4548-4", "2015-01-01", 6.5),
          lab("39156-5", "2015-01-01", 31.2),
          lab("8480-6", "2015-01-01", 128),
          lab("33914-3", "2015-01-01", 88),
        ],
      }),
    ).toMatchObject({
      hba1c_latest: 6.5,
      bmi_latest: 31.2,
      sbp_latest: 128,
      egfr_latest: 88,
    });
  });
  test.each(["85354-9", "55284-4"])(
    "systolic pressure is read from a %s panel",
    (panelCode) => {
      expect(
        features({ observations: [bpPanel("2015-01-01", 141, panelCode)] })
          .sbp_latest,
      ).toBe(141);
    },
  );
  test("a value outside the model's range is an error that names the feature", () => {
    expect(() => hba1c(lab("4548-4", "2015-01-01", 45))).toThrow(
      /hba1c_latest/,
    );
  });
});

test("provenance says which records and dates each value came from", () => {
  const { provenance } = build({
    encounters: [visit("2015-02-03T10:00:00Z")],
    observations: [lab("4548-4", "2015-03-01T10:00:00Z", 6.8)],
  });
  expect(provenance.prior_emergency_2y).toMatchObject({
    resourceType: "Encounter",
    items: [{ date: "2015-02-03" }],
  });
  expect(provenance.hba1c_latest).toMatchObject({
    resourceType: "Observation",
    items: [{ date: "2015-03-01" }],
  });
  expect(provenance.bmi_latest.items).toEqual([]);
});
