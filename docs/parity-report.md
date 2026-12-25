# Feature parity report

Written by `tools/parity/compare.py`; do not edit by hand. The same synthetic people
were exported by Synthea as CSV and as FHIR. The training SQL, ported to DuckDB, built
the reference features from the CSV. The app's own code built them from the FHIR.
ADR 0003 explains the method and every gap.

2258 people, 173 with type 2 diabetes, 173 meeting the training rules that apply at prediction time.

## Cohort

| Check | Patients compared | Exact matches | Match rate |
| --- | ---: | ---: | ---: |
| Cohort membership | 173 | 173 | 100% |
| Index date | 173 | 173 | 100% |

## Features

| Feature | Patients compared | Exact matches | Match rate |
| --- | ---: | ---: | ---: |
| `age_at_index` | 173 | 173 | 100% |
| `gender` | 173 | 173 | 100% |
| `prior_ambulatory_2y` | 173 | 172 | 99.4% |
| `prior_emergency_2y` | 173 | 173 | 100% |
| `prior_inpatient_2y` | 173 | 173 | 100% |
| `prior_urgentcare_2y` | 173 | 173 | 100% |
| `prior_prediabetes` | 173 | 173 | 100% |
| `active_conditions_at_index` | 173 | 173 | 100% |
| `active_medications_at_index` | 173 | 147 | 84.9% |
| `hba1c_latest` | 173 | 173 | 100% |
| `bmi_latest` | 173 | 173 | 100% |
| `sbp_latest` | 173 | 173 | 100% |
| `egfr_latest` | 173 | 173 | 100% |

## Features, exact training cohort only

The same comparison, limited to patients who also have the year of follow-up that
training required.

| Feature | Patients compared | Exact matches | Match rate |
| --- | ---: | ---: | ---: |
| `age_at_index` | 166 | 166 | 100% |
| `gender` | 166 | 166 | 100% |
| `prior_ambulatory_2y` | 166 | 165 | 99.3% |
| `prior_emergency_2y` | 166 | 166 | 100% |
| `prior_inpatient_2y` | 166 | 166 | 100% |
| `prior_urgentcare_2y` | 166 | 166 | 100% |
| `prior_prediabetes` | 166 | 166 | 100% |
| `active_conditions_at_index` | 166 | 166 | 100% |
| `active_medications_at_index` | 166 | 141 | 84.9% |
| `hba1c_latest` | 166 | 166 | 100% |
| `bmi_latest` | 166 | 166 | 100% |
| `sbp_latest` | 166 | 166 | 100% |
| `egfr_latest` | 166 | 166 | 100% |

## Example mismatches

Up to 5 per check. Ids are Synthea's, for made-up people.

- `prior_ambulatory_2y`, `7a90a5a5-433a-9435-e809-70d5be584016`: training 1, app 2
- `active_medications_at_index`, `014fdd51-d5c6-7045-6ab6-3ef8a581dfca`: training 1, app 2
- `active_medications_at_index`, `1097f9ce-ba3b-34ef-73c3-98db2527aeab`: training 3, app 2
- `active_medications_at_index`, `14b4237b-95dd-cd17-97f2-e995d9b0144f`: training 4, app 2
- `active_medications_at_index`, `15e93d16-025d-6783-4096-4b702f357d7e`: training 1, app 0
- `active_medications_at_index`, `16d53232-401c-b76b-7555-dfb6ee8b4107`: training 2, app 1

## Effect of the remaining mismatches on the risk

26 of 173 patients have at least one input that differs. For each, the live model scored both sets of inputs. Changes are in percentage points of risk (app minus training).

| Measure | Percentage points |
| --- | ---: |
| Median size of change | 0.23 |
| Largest change | 0.62 |
| Mean change, keeping the sign | +0.15 |
| Patients whose risk moves by 1 point or more | 0 |
