import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { buildFeatures } from "@/lib/features/build";
import { checkEligibility } from "@/lib/features/eligibility";
import type { PatientRecord } from "@/lib/fhir/record";
import type { Patient } from "@/lib/fhir/types";
import type { Features } from "@/lib/model/schema";

/**
 * Ten synthetic patients whose expected values came from the TRAINING SQL, not from this
 * app. If one of these fails, the app no longer builds inputs the way the model learned
 * them. Made by tools/parity/make_golden.ts; see ADR 0003.
 */
const FOLDER = path.join(import.meta.dirname, "../fixtures/golden");

interface Golden {
  patient: Patient;
  record: PatientRecord;
  expected: { index_date: string; features: Features };
}

const files = fs.readdirSync(FOLDER).filter((f) => f.endsWith(".json"));

test("there are ten golden patients, under 1 MB together", () => {
  expect(files).toHaveLength(10);
  const bytes = files.map((f) => fs.statSync(path.join(FOLDER, f)).size);
  expect(bytes.reduce((a, b) => a + b, 0)).toBeLessThan(1_000_000);
});

describe("features match the training pipeline", () => {
  test.each(files)("%s", (file) => {
    const { patient, record, expected } = JSON.parse(
      fs.readFileSync(path.join(FOLDER, file), "utf8"),
    ) as Golden;
    const firstVisit = record.encounters
      .flatMap((e) => e.period?.start ?? [])
      .sort((a, b) => Date.parse(a) - Date.parse(b))[0];

    const { eligible, indexDate } = checkEligibility(
      patient,
      record.conditions,
      firstVisit,
    );
    expect({ eligible, indexDate }).toEqual({
      eligible: true,
      indexDate: expected.index_date,
    });
    expect(buildFeatures(patient, record, expected.index_date).features).toEqual(
      expected.features,
    );
  });
});
