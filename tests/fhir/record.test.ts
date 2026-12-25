import { expect, test } from "vitest";
import type { FhirRequester } from "@/lib/fhir/patients";
import { fetchRecord } from "@/lib/fhir/record";

test("follows every page, asks a little wider than each rule, and drops other resources", async () => {
  const calls: { url: string; options: unknown }[] = [];
  const client = {
    request: async ({ url }: { url: string }, options: unknown) => {
      calls.push({ url: decodeURIComponent(url), options });
      return [
        { resourceType: url.split("?")[0] },
        { resourceType: "OperationOutcome" },
      ];
    },
  } as unknown as FhirRequester;

  const record = await fetchRecord(client, "p1", "2015-06-01");

  expect(calls.map((c) => c.url)).toEqual([
    "Encounter?patient=p1&date=ge2013-05-31&_count=200",
    "Condition?patient=p1&_count=200",
    "MedicationRequest?patient=p1&authoredon=lt2015-06-02&_count=200",
    "Observation?patient=p1&code=http://loinc.org|4548-4,http://loinc.org|39156-5,http://loinc.org|33914-3,http://loinc.org|8480-6,http://loinc.org|85354-9,http://loinc.org|55284-4&date=ge2012-05-31&date=lt2015-06-03&_count=200",
  ]);
  for (const call of calls) {
    expect(call.options).toEqual({ pageLimit: 0, flat: true });
  }
  expect(record.observations).toEqual([{ resourceType: "Observation" }]);
});
