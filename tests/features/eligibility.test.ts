import { describe, expect, test } from "vitest";
import { addDays, toUtcDate, toWrittenDate } from "@/lib/features/dates";
import { checkEligibility } from "@/lib/features/eligibility";
import type { Condition, Patient } from "@/lib/fhir/types";

const INDEX = "2015-06-01";
const patient: Patient = { resourceType: "Patient", birthDate: "1960-01-15" };

const condition = (code: string, onsetDateTime?: string): Condition => ({
  resourceType: "Condition",
  code: { coding: [{ system: "http://snomed.info/sct", code }] },
  onsetDateTime,
});
const t2d = (onset?: string) => condition("44054006", onset);

const check = (
  overrides: {
    patient?: Patient;
    conditions?: Condition[];
    first?: string | null;
  } = {},
) =>
  checkEligibility(
    overrides.patient ?? patient,
    overrides.conditions ?? [t2d(`${INDEX}T09:30:00Z`)],
    overrides.first === undefined ? "2001-02-03T10:00:00Z" : overrides.first,
  );

const failed = (result: ReturnType<typeof check>) =>
  result.rules.filter((r) => !r.passed).map((r) => r.id);

describe("checkEligibility mirrors cohort_candidates.sql", () => {
  test("an eligible patient passes all four rules", () => {
    const result = check();
    expect(result).toMatchObject({
      eligible: true,
      indexDate: INDEX,
      ageAtIndex: 55,
    });
    expect(result.rules).toHaveLength(4);
    expect(failed(result)).toEqual([]);
  });

  test("the index date is the earliest diagnosis, whatever the order", () => {
    const result = check({ conditions: [t2d("2018-01-01"), t2d(INDEX)] });
    expect(result.indexDate).toBe(INDEX);
  });

  test("the index date is the date as written, not the UTC date", () => {
    // Stage 6: converting to UTC moved 17% of index dates by a day.
    const result = check({ conditions: [t2d("2015-05-31T22:00:00-04:00")] });
    expect(result.indexDate).toBe("2015-05-31");
  });

  test("no type 2 diabetes", () => {
    const result = check({ conditions: [condition("714628002", INDEX)] });
    expect(result).toMatchObject({ eligible: false, indexDate: null });
    expect(result.rules[0].detail).toMatch(/No type 2 diabetes/);
  });

  test("cystic-fibrosis-related diabetes, even with no date", () => {
    const result = check({ conditions: [t2d(INDEX), condition("427089005")] });
    expect(failed(result)).toEqual(["not_cf_diabetes"]);
  });

  test.each([
    ["the day before turning 18", "1997-06-02", false],
    ["on the 18th birthday", "1997-06-01", true],
  ])("age at diagnosis: %s", (_, birthDate, eligible) => {
    expect(check({ patient: { ...patient, birthDate } }).eligible).toBe(
      eligible,
    );
  });

  test("under 18 at index fails the adult rule only", () => {
    const result = check({ patient: { ...patient, birthDate: "2000-01-01" } });
    expect(failed(result)).toEqual(["adult"]);
  });

  test("less than 730 days of history fails", () => {
    const result = check({ first: addDays(INDEX, -729) });
    expect(failed(result)).toEqual(["two_years_history"]);
  });

  test("exactly 730 days of history passes", () => {
    expect(check({ first: addDays(INDEX, -730) }).eligible).toBe(true);
  });

  test("no recorded visit fails, as COALESCE(..., false) does in the SQL", () => {
    expect(failed(check({ first: null }))).toEqual(["two_years_history"]);
  });

  test("a missing onset date fails with a clear reason", () => {
    const result = check({ conditions: [t2d(undefined)] });
    expect(result).toMatchObject({ eligible: false, indexDate: null });
    expect(result.rules[0].detail).toMatch(/without a full onset date/);
  });

  test("a missing birth date cannot pass the adult rule", () => {
    const result = check({ patient: { resourceType: "Patient" } });
    expect(failed(result)).toEqual(["adult"]);
  });
});

describe("dates", () => {
  test("timestamps become UTC calendar dates; plain dates are kept", () => {
    expect(toUtcDate("2015-05-31T21:30:00-04:00")).toBe("2015-06-01");
    expect(toUtcDate("2015-05-31T21:30:00Z")).toBe("2015-05-31");
    expect(toUtcDate("2015-05-31")).toBe("2015-05-31");
  });
  test("written dates ignore the time zone", () => {
    expect(toWrittenDate("2015-05-31T21:30:00-04:00")).toBe("2015-05-31");
    expect(toWrittenDate("2015-05")).toBeNull();
    expect(toWrittenDate(undefined)).toBeNull();
  });
  test("a date without a day is not a usable date", () => {
    expect(toUtcDate("2015")).toBeNull();
    expect(toUtcDate("2015-05")).toBeNull();
    expect(toUtcDate(undefined)).toBeNull();
  });
  test("day arithmetic crosses leap years", () => {
    expect(addDays("2016-03-01", -1)).toBe("2016-02-29");
    expect(addDays("2020-06-01", -730)).toBe("2018-06-02");
  });
});
