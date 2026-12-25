# Feature mapping: training SQL to FHIR

How each of the model's 13 inputs is built from a patient's FHIR R4 record. The rules come from
[`features.sql`](reference/features.sql) and are implemented in
[`src/lib/features/build.ts`](../src/lib/features/build.ts). Match rates are in the
[parity report](parity-report.md), and the reasons behind each choice are in
[ADR 0003](adr/0003-feature-parity.md).

The **index date** is the earliest `onsetDateTime` of a Condition with SNOMED CT `44054006`
(type 2 diabetes). Predictions are made as of the end of that day.

| Feature | Rule | FHIR source | Match |
| --- | --- | --- | ---: |
| `age_at_index` | Whole years from birth to the index date | `Patient.birthDate` | 100% |
| `gender` | `male` is M, `female` is F; anything else cannot be scored | `Patient.gender` | 100% |
| `prior_ambulatory_2y` | Ambulatory visits from 730 days before the index date up to the day before it | `Encounter.class`, `type`, `reasonCode`, `period.start` | 99.4% |
| `prior_emergency_2y` | Emergency visits, same window | Same | 100% |
| `prior_inpatient_2y` | Inpatient stays, same window, without skilled nursing | Same | 100% |
| `prior_urgentcare_2y` | Urgent care visits, same window | Same | 100% |
| `prior_prediabetes` | SNOMED CT `714628002` with onset before the index date | `Condition.code`, `onsetDateTime` | 100% |
| `active_conditions_at_index` | Distinct codes with onset before the index date and not resolved before it | `Condition.code`, `onsetDateTime`, `abatementDateTime` | 100% |
| `active_medications_at_index` | Distinct drugs started before the index date and still being taken on it; the end is inferred | `MedicationRequest.medication[x]`, `authoredOn`, `status` | 84.9% |
| `hba1c_latest` | Latest LOINC `4548-4`, from 1,095 days before the index date up to and including it | `Observation.valueQuantity` | 100% |
| `bmi_latest` | Latest LOINC `39156-5`, same window | `Observation.valueQuantity` | 100% |
| `sbp_latest` | Latest LOINC `8480-6`, same window | `Observation.component` of a blood pressure panel (`85354-9` or `55284-4`), or a standalone value | 100% |
| `egfr_latest` | Latest LOINC `33914-3`, same window | `Observation.valueQuantity` | 100% |

Condition dates are used as written. All other timestamps become UTC calendar dates. Labs are
rounded to one decimal. Each of these matches the training data.
