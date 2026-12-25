import { describe, expect, test } from "vitest";
import { countedClass } from "@/lib/features/encounterClass";
import { because, visit } from "../fixtures/fhir";

const classOf = (
  classCode: string,
  type: string,
  reason?: string,
  visitsWithLabs: string[] = [],
) =>
  countedClass(
    visit("2015-01-01", classCode, type, {
      id: "v1",
      ...(reason ? because(reason) : {}),
    }),
    new Set(visitsWithLabs),
  );

describe("the FHIR class alone is enough", () => {
  test.each([
    ["an emergency visit", "EMER", "50849002", "emergency"],
    ["an inpatient stay", "IMP", "32485007", "inpatient"],
    ["a virtual visit", "VR", "185317003", null],
    ["home health or hospice", "HH", "439708006", null],
  ])("%s", (_, classCode, type, expected) => {
    expect(classOf(classCode, type)).toBe(expected);
  });
});

describe("classes that Synthea's CSV keeps apart but its FHIR merges", () => {
  test.each([
    ["urgent care", "AMB", "702927004", undefined, "urgentcare"],
    ["a move to home health care", "AMB", "308335008", "1871000124103", "urgentcare"],
    ["a wellness examination", "AMB", "162673000", undefined, null],
    ["a well child visit", "AMB", "410620009", undefined, null],
    ["a vaccination (outpatient)", "AMB", "33879002", undefined, null],
    ["contraception care (outpatient)", "AMB", "308335008", "389095005", null],
    ["otitis media (outpatient)", "AMB", "185345009", "65363002", null],
    ["another symptom", "AMB", "185345009", "444814009", "ambulatory"],
    ["a chronic pain problem visit (outpatient)", "AMB", "185347001", "82423001", null],
    ["another problem visit", "AMB", "185347001", "431857002", "ambulatory"],
    ["an outpatient PROCEDURE, which is ambulatory", "AMB", "371883000", undefined, "ambulatory"],
    ["a skilled nursing stay", "IMP", "32485007", "25675004", null],
  ])("%s", (_, classCode, type, reason, expected) => {
    expect(classOf(classCode, type, reason)).toBe(expected);
  });
});

describe("a check-up", () => {
  const CHECK_UP = "185349003";
  test("with a reason is ambulatory, even if labs were taken", () => {
    expect(classOf("AMB", CHECK_UP, "431857002", ["v1"])).toBe("ambulatory");
  });
  test("with no reason is outpatient if labs were taken at it", () => {
    expect(classOf("AMB", CHECK_UP, undefined, ["v1"])).toBeNull();
  });
  test("with no reason and no labs is ambulatory", () => {
    expect(classOf("AMB", CHECK_UP, undefined, ["another"])).toBe("ambulatory");
  });
});

test("a visit with no class is not counted", () => {
  expect(countedClass({ resourceType: "Encounter" }, new Set())).toBeNull();
});
