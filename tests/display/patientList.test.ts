import { describe, expect, test } from "vitest";
import {
  hideBlankRecords,
  isBlankRecord,
  listSummary,
  readSearch,
  writeSearch,
} from "@/lib/display/patientList";
import type { Patient } from "@/lib/fhir/types";

const read = (query: string) => readSearch(new URLSearchParams(query));
const patient = (fields: Partial<Patient> = {}) => ({
  resourceType: "Patient" as const,
  id: "a",
  ...fields,
});

describe("the search in the page address", () => {
  test.each([
    ["", true],
    ["q=smith", true],
    ["t2d=1", true], // Links saved before the filter was on by default.
    ["t2d=0", false],
    ["q=smith&t2d=0", false],
  ])("?%s: diabetes filter on is %s", (query, on) => {
    expect(read(query).t2dOnly).toBe(on);
  });

  test("the default search keeps the address clean", () => {
    expect(writeSearch({ term: "  ", t2dOnly: true })).toBe("");
  });

  test.each([
    { term: "", t2dOnly: true },
    { term: "", t2dOnly: false },
    { term: "o'neil & co", t2dOnly: true },
    { term: "smith", t2dOnly: false },
  ])("%o survives a reload", (search) => {
    expect(read(writeSearch(search))).toEqual(search);
  });
});

describe("blank test records", () => {
  test.each([
    ["no name field", {}],
    ["an empty name list", { name: [] }],
    ["names with nothing in them", { name: [{}, { use: "official" }] }],
    ["only spaces", { name: [{ text: " ", family: "", given: ["  "] }] }],
  ])("%s and no birth date: hidden", (_, fields) => {
    expect(isBlankRecord(patient(fields))).toBe(true);
  });

  test.each([
    ["a birth date but no name", { birthDate: "1950" }],
    ["a surname only", { name: [{ family: "Smith" }] }],
    ["a given name only", { name: [{ given: ["Ana"] }] }],
    ["a text name only", { name: [{ text: "Ana Smith" }] }],
    ["a name after a blank one", { name: [{}, { family: "Smith" }] }],
  ])("%s: still shown", (_, fields) => {
    expect(isBlankRecord(patient(fields))).toBe(false);
  });

  test("the rest keep their order, and the hidden ones are counted", () => {
    const b = patient({ id: "b", birthDate: "1950-01-01" });
    const d = patient({ id: "d", name: [{ family: "Smith" }] });
    expect(
      hideBlankRecords([patient(), b, patient({ id: "c" }), d]),
    ).toEqual({ shown: [b, d], hiddenCount: 2 });
  });
});

describe("listSummary", () => {
  const all = { term: "", t2dOnly: false };
  const list = { shownCount: 24, hiddenCount: 0, hasMore: false };

  test("says how many records are hidden", () => {
    expect(listSummary(all, { ...list, hiddenCount: 9 })).toBe(
      "Showing 24 patients. 9 test records without a name or birth date are hidden.",
    );
    expect(listSummary(all, { ...list, hiddenCount: 1 })).toContain(
      "1 test record without a name or birth date is hidden.",
    );
  });

  test("does not mention hidden records when there are none", () => {
    expect(listSummary(all, { ...list, hasMore: true })).toBe(
      "Showing 24 patients. More are available.",
    );
  });

  test("names the filter and the search", () => {
    expect(
      listSummary({ term: " smi ", t2dOnly: true }, { ...list, shownCount: 1 }),
    ).toBe("Showing 1 patient with type 2 diabetes whose name matches “smi”.");
  });

  test("a page of only hidden records is not described as no patients", () => {
    expect(
      listSummary(all, { shownCount: 0, hiddenCount: 24, hasMore: true }),
    ).toBe(
      "Showing 0 patients. 24 test records without a name or birth date are hidden. More are available.",
    );
  });

  test("an empty answer says none were found", () => {
    expect(
      listSummary({ term: "zz", t2dOnly: true }, { ...list, shownCount: 0 }),
    ).toBe("No patients with type 2 diabetes whose name matches “zz” were found.");
  });
});
