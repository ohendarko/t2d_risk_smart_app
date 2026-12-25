import { CF_DIABETES_CODE, hasCode, SNOMED, T2D_CODE } from "@/lib/fhir/codes";
import { ageOn, formatDate } from "@/lib/fhir/format";
import type { Condition, Patient } from "@/lib/fhir/types";
import { addDays, type IsoDate, toUtcDate, toWrittenDate } from "./dates";

/** Days of history needed before the diagnosis, from cohort_candidates.sql. */
export const LOOKBACK_DAYS = 730;
export const ADULT_AGE = 18;

export interface EligibilityRule {
  id: "type2_diabetes" | "not_cf_diabetes" | "adult" | "two_years_history";
  label: string;
  passed: boolean;
  detail: string;
}

export interface Eligibility {
  eligible: boolean;
  /** The prediction date: the first type 2 diabetes diagnosis. */
  indexDate: IsoDate | null;
  ageAtIndex: number | null;
  rules: EligibilityRule[];
}

/**
 * Checks the rules in docs/reference/cohort_candidates.sql that apply at prediction time.
 *
 * The SQL has one more rule, has_365d_followup: the patient must have been followed for a
 * year after diagnosis. Training needed that to know whether the outcome happened. Here
 * that year is what the model predicts, so requiring it would make no sense.
 */
export function checkEligibility(
  patient: Patient,
  conditions: Condition[],
  firstEncounterDate: string | null,
): Eligibility {
  const t2d = conditions.filter((c) => hasCode(c.code, SNOMED, T2D_CODE));
  const indexDate = earliest(t2d.map((c) => toWrittenDate(c.onsetDateTime)));
  const ageAtIndex = indexDate ? ageOn(patient.birthDate, indexDate) : null;

  const rules = [
    diabetesRule(t2d.length > 0, indexDate),
    cfRule(conditions),
    adultRule(indexDate, ageAtIndex),
    historyRule(indexDate, toUtcDate(firstEncounterDate ?? undefined)),
  ];
  return {
    eligible: rules.every((rule) => rule.passed),
    indexDate,
    ageAtIndex,
    rules,
  };
}

const NEEDS_INDEX_DATE = "Cannot be checked without a diagnosis date.";

function diabetesRule(
  hasT2d: boolean,
  indexDate: IsoDate | null,
): EligibilityRule {
  let detail = "No type 2 diabetes diagnosis is recorded.";
  if (indexDate) detail = `First diagnosed on ${formatDate(indexDate)}.`;
  else if (hasT2d) {
    detail =
      "Type 2 diabetes is recorded without a full onset date, so there is no date to predict from.";
  }
  return {
    id: "type2_diabetes",
    label: "Has a dated type 2 diabetes diagnosis",
    passed: indexDate !== null,
    detail,
  };
}

function cfRule(conditions: Condition[]): EligibilityRule {
  const found = conditions.some((c) =>
    hasCode(c.code, SNOMED, CF_DIABETES_CODE),
  );
  return {
    id: "not_cf_diabetes",
    label: "Diabetes is not caused by cystic fibrosis",
    passed: !found,
    detail: found
      ? "Diabetes due to cystic fibrosis is recorded. The model was not trained on these patients."
      : "No diabetes due to cystic fibrosis is recorded.",
  };
}

function adultRule(
  indexDate: IsoDate | null,
  age: number | null,
): EligibilityRule {
  let detail = NEEDS_INDEX_DATE;
  if (indexDate) {
    detail =
      age === null
        ? "Cannot be checked: no usable birth date is recorded."
        : `Aged ${age} at diagnosis.`;
  }
  return {
    id: "adult",
    label: `Aged ${ADULT_AGE} or over at diagnosis`,
    passed: age !== null && age >= ADULT_AGE,
    detail,
  };
}

function historyRule(
  indexDate: IsoDate | null,
  firstEncounter: IsoDate | null,
): EligibilityRule {
  let detail = NEEDS_INDEX_DATE;
  let passed = false;
  if (indexDate && !firstEncounter) {
    detail = "No dated visit is recorded.";
  } else if (indexDate && firstEncounter) {
    // SQL: first_encounter_date <= date_add('day', -730, index_date). Day 730 passes.
    const cutoff = addDays(indexDate, -LOOKBACK_DAYS);
    passed = firstEncounter <= cutoff;
    detail = passed
      ? `First recorded visit was on ${formatDate(firstEncounter)}.`
      : `First recorded visit was on ${formatDate(firstEncounter)}. It needed to be on or before ${formatDate(cutoff)}.`;
  }
  return {
    id: "two_years_history",
    label: `At least two years (${LOOKBACK_DAYS} days) of records before diagnosis`,
    passed,
    detail,
  };
}

function earliest(dates: (IsoDate | null)[]): IsoDate | null {
  return dates.reduce(
    (min, d) => (d !== null && (min === null || d < min) ? d : min),
    null,
  );
}
