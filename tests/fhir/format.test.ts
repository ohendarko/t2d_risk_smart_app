import { describe, expect, test } from "vitest";
import {
  ageOn,
  displayName,
  formatDate,
  genderLabel,
  NO_NAME,
  today,
} from "@/lib/fhir/format";

describe("displayName", () => {
  test("prefers the official name over the first one", () => {
    expect(
      displayName({
        name: [
          { use: "nickname", given: ["Lizzy"], family: "Bell" },
          { use: "official", given: ["Elizabeth", "Ann"], family: "Bell" },
        ],
      }),
    ).toBe("Elizabeth Ann Bell");
  });
  test("falls back to the first name when none is official", () => {
    expect(displayName({ name: [{ given: ["Sam"], family: "Lee" }] })).toBe(
      "Sam Lee",
    );
  });
  test("handles a missing given name", () => {
    expect(displayName({ name: [{ family: "Lee" }] })).toBe("Lee");
  });
  test("handles a text-only name", () => {
    expect(displayName({ name: [{ text: "Sam Lee" }] })).toBe("Sam Lee");
  });
  test("says so when there is no name at all", () => {
    expect(displayName({})).toBe(NO_NAME);
    expect(displayName({ name: [] })).toBe(NO_NAME);
    expect(displayName({ name: [{}] })).toBe(NO_NAME);
  });
});

describe("ageOn", () => {
  test.each([
    ["the day before a birthday", "1960-06-15", "2020-06-14", 59],
    ["on a birthday", "1960-06-15", "2020-06-15", 60],
    ["the day after a birthday", "1960-06-15", "2020-06-16", 60],
    ["born 29 February, 27 February of a normal year", "1960-02-29", "2019-02-27", 58],
    ["born 29 February, 28 February of a normal year", "1960-02-29", "2019-02-28", 59],
    ["born 29 February, 28 February of a leap year", "1960-02-29", "2020-02-28", 59],
    ["born 29 February, 29 February of a leap year", "1960-02-29", "2020-02-29", 60],
  ])("%s", (_, birth, on, expected) => {
    expect(ageOn(birth, on)).toBe(expected);
  });
  test("is null for a missing, partial or future birth date", () => {
    expect(ageOn(undefined, "2020-01-01")).toBeNull();
    expect(ageOn("1960", "2020-01-01")).toBeNull();
    expect(ageOn("2021-01-01", "2020-01-01")).toBeNull();
  });
});

test("genderLabel names each FHIR value and admits when none is recorded", () => {
  expect(genderLabel("male")).toBe("Male");
  expect(genderLabel("female")).toBe("Female");
  expect(genderLabel("other")).toBe("Other");
  expect(genderLabel("unknown")).toBe("Gender not recorded");
  expect(genderLabel(undefined)).toBe("Gender not recorded");
});

test("formatDate spells out full dates and leaves partial ones alone", () => {
  expect(formatDate("2019-03-03")).toBe("3 March 2019");
  expect(formatDate("1950-03")).toBe("1950-03");
  expect(formatDate(undefined)).toBe("not recorded");
});

test("today uses the local calendar date", () => {
  expect(today(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});
