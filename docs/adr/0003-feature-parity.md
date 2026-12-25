# ADR 0003: Feature parity with the training pipeline

Status: accepted · 2026-12-25

## Context

The model learned from features built by SQL on Synthea's **CSV** export. The app builds the
same features in TypeScript from **FHIR**. If the two differ, the model still returns a
number, but a wrong one, and nothing crashes. Only a comparison on the same people shows it.

## Method

1. Synthea v4.0.0 generated 2,258 people (2,000 living) as both CSV and FHIR R4, with the
   model repo's seeds and reference date.
2. `reference.py` ran the training SQL, ported to DuckDB, on the CSV.
3. `app_side.ts` ran the app's own `checkEligibility` and `buildFeatures` on the FHIR.
4. `compare.py` compared them patient by patient. A match means exactly equal.
5. The rules were then run, unchanged, on a second population from a different seed
   (1,153 people), to check they had not been fitted to the first.

## Result

| | First run | Final | Second population |
| --- | ---: | ---: | ---: |
| Patients in the cohort | 173 | 173 | 83 |
| Cohort membership | 100% | 100% | 100% |
| Index date | 82.6% | 100% | 100% |
| `age_at_index`, `gender` | 100% | 100% | 100% |
| `prior_ambulatory_2y` | 29.4% | 99.4% | 100% |
| `prior_emergency_2y` | 100% | 100% | 100% |
| `prior_inpatient_2y` | 97.1% | 100% | 100% |
| `prior_urgentcare_2y` | 98.8% | 100% | 100% |
| `prior_prediabetes` | 100% | 100% | 100% |
| `active_conditions_at_index` | 100% | 100% | 100% |
| `active_medications_at_index` | 52.6% | **84.9%** | **84.3%** |
| `hba1c_latest` | 14.4% | 100% | 100% |
| `bmi_latest` | 16.1% | 100% | 100% |
| `sbp_latest` | 83.8% | 100% | 100% |
| `egfr_latest` | 7.5% | 100% | 100% |

Full figures for the main population: [parity report](../parity-report.md).

## Decisions the data forced

- **Condition dates are used as written, not converted to UTC.** The training SQL took them
  from the date text. The original plan was to convert every date to UTC, which moved 17% of
  index dates by a day, and labs and visits with them. Visits, prescriptions and labs are
  still compared as UTC dates, as in training.
- **Labs are rounded to one decimal**, because the training CSV holds one.
- **Visit class uses the type and reason codes.** Synthea's FHIR gives ambulatory, urgent
  care, wellness and outpatient visits one class (`AMB`), and inpatient and skilled nursing
  stays another (`IMP`). Across all 2,258 people, each pair of type and reason belonged to one
  CSV class, except check-ups with no reason. Those count as ambulatory unless a lab or vital
  sign the model uses was recorded at the visit.
- **Medication end dates are inferred.** FHIR has a status as of today but no stop date. A
  drug counts as active at the index date if a prescription from before it is still active, or
  if the drug was prescribed in the 400 days before it and again on or after it. The 400-day
  limit was chosen on half the patients (83% exact) and then checked on the other half (87%).

## Remaining gaps

| Gap | Size | Why |
| --- | --- | --- |
| `active_medications_at_index` | 26 of 173 patients (15%) | FHIR does not say when a prescription ended. Short courses under way on the index date are missed, and drugs paused around it can be counted. |
| `prior_ambulatory_2y` | 1 of 173 patients, by one visit | An outpatient check-up with no reason and no lab recorded looks the same as an ambulatory one. |

**Effect on the risk.** For the 26 patients with any difference, the live model scored both
sets of inputs. The median change was 0.23 percentage points and the largest was 0.62. No
patient moved by a full point.

## Limits of this evidence

- It shows parity for **Synthea v4.0.0**. The model repo does not record which Synthea version
  made its training data. The CSV columns match its table definitions.
- The SMART sandbox holds data from **older Synthea versions**, which use some different visit
  codes. There is no CSV for those patients, so parity cannot be measured on them. Ambulatory
  counts are the most likely to be affected.
- The visit and medication rules describe how Synthea writes records. Data from a real
  hospital would need its own mapping and its own comparison.
- For people born on 29 February, the app and DuckDB agree with each other. That Athena does
  the same is an assumption; it was not run.

## Consequences

- Ten patients, with the features the training SQL gave them, are kept as golden tests in
  `tests/fixtures/golden/`. A change that breaks parity for them fails `npm test`.
- Any change to `src/lib/features` should be followed by a rerun of `tools/parity`.
