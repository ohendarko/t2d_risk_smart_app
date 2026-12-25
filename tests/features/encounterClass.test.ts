import { expect, test } from "vitest";
import { countedClass } from "@/lib/features/encounterClass";
import { visit } from "../fixtures/fhir";

test.each([
  ["an emergency visit", "EMER", "50849002", "emergency"],
  ["an inpatient stay", "IMP", "183452005", "inpatient"],
  ["a problem visit", "AMB", "185347001", "ambulatory"],
  ["urgent care", "AMB", "702927004", "urgentcare"],
  ["a wellness check", "AMB", "162673000", null],
  ["a virtual visit", "VR", "185317003", null],
  ["home health", "HH", "185347001", null],
])("%s (%s, type %s) is %s", (_, classCode, typeCode, expected) => {
  expect(countedClass(visit("2015-01-01", classCode, typeCode))).toBe(expected);
});

test("a visit with no class is not counted", () => {
  expect(countedClass({ resourceType: "Encounter" })).toBeNull();
});
