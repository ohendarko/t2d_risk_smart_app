import { describe, expect, test } from "vitest";
import { displayName, NO_NAME } from "@/lib/fhir/format";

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
