import { expect, test } from "vitest";
import type { FhirRequester } from "@/lib/fhir/patients";
import { fetchRecord, withMedicationCodes } from "@/lib/fhir/record";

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
    "MedicationRequest?patient=p1&_include=MedicationRequest:medication&_count=200",
    "Observation?patient=p1&code=http://loinc.org|4548-4,http://loinc.org|39156-5,http://loinc.org|33914-3,http://loinc.org|8480-6,http://loinc.org|85354-9,http://loinc.org|55284-4&date=ge2012-05-31&date=lt2015-06-03&_count=200",
  ]);
  for (const call of calls) {
    expect(call.options).toEqual({ pageLimit: 0, flat: true });
  }
  expect(record.observations).toEqual([{ resourceType: "Observation" }]);
});

test("a prescription that points to a Medication resource gets its code", () => {
  const aspirin = { coding: [{ code: "243670" }] };
  const inline = {
    resourceType: "MedicationRequest" as const,
    medicationCodeableConcept: { coding: [{ code: "860975" }] },
  };
  const pointing = (reference: string) => ({
    resourceType: "MedicationRequest" as const,
    medicationReference: { reference },
  });
  const [kept, server, bundle, unknown] = withMedicationCodes(
    [
      inline,
      pointing("Medication/m1"),
      pointing("urn:uuid:m1"),
      pointing("Medication/other"),
    ],
    [{ resourceType: "Medication", id: "m1", code: aspirin }],
  );
  expect(kept).toBe(inline);
  expect(server.medicationCodeableConcept).toBe(aspirin);
  expect(bundle.medicationCodeableConcept).toBe(aspirin);
  expect(unknown.medicationCodeableConcept).toBeUndefined();
});
