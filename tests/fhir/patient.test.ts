import { expect, test, vi } from "vitest";
import {
  fetchEligibilityRecords,
  fetchPatient,
  medicalRecordNumber,
} from "@/lib/fhir/patient";
import type { FhirRequester } from "@/lib/fhir/patients";

const asClient = (request: unknown) => ({ request }) as unknown as FhirRequester;

test("a patient the server does not have is null, not an error", async () => {
  const gone = asClient(async () => {
    throw Object.assign(new Error(), { status: 404 });
  });
  expect(await fetchPatient(gone, "abc")).toBeNull();
});

test("a server failure stays an error", async () => {
  const broken = asClient(async () => {
    throw Object.assign(new Error(), { status: 500 });
  });
  await expect(fetchPatient(broken, "abc")).rejects.toMatchObject({
    status: 500,
  });
});

test("an id with characters FHIR forbids is never requested", async () => {
  const request = vi.fn();
  expect(await fetchPatient(asClient(request), "../Practitioner")).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

test("asks only for the two diabetes codes and the earliest encounter", async () => {
  const urls: string[] = [];
  const client = asClient(async ({ url }: { url: string }) => {
    urls.push(decodeURIComponent(url));
    return url.startsWith("Condition")
      ? [{ resourceType: "Condition" }, { resourceType: "OperationOutcome" }]
      : {
          resourceType: "Bundle",
          entry: [
            {
              resource: {
                resourceType: "Encounter",
                period: { start: "2001-02-03" },
              },
            },
          ],
        };
  });
  expect(await fetchEligibilityRecords(client, "p1")).toEqual({
    conditions: [{ resourceType: "Condition" }],
    firstEncounterDate: "2001-02-03",
  });
  expect(urls).toEqual([
    "Condition?patient=p1&code=http://snomed.info/sct|44054006,http://snomed.info/sct|427089005",
    "Encounter?patient=p1&_sort=date&_count=1",
  ]);
});

test("the MRN is the identifier typed MR", () => {
  const typed = (code: string, value: string) => ({
    type: { coding: [{ code }] },
    value,
  });
  expect(
    medicalRecordNumber({
      resourceType: "Patient",
      identifier: [{ value: "x" }, typed("SS", "1"), typed("MR", "M-42")],
    }),
  ).toBe("M-42");
  expect(medicalRecordNumber({ resourceType: "Patient" })).toBeNull();
});
