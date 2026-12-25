-- Predictors for each cohort patient, using only data strictly before the index date.
-- audit_* columns are for the leakage check and are never used as model inputs.
CREATE TABLE features
WITH (format = 'PARQUET', write_compression = 'SNAPPY',
      external_location = 's3://${DATA_BUCKET}/${PREFIX}derived/features/')
AS
WITH enc AS (
  SELECT
    c.patient_id,
    COUNT_IF(e.encounter_class = 'ambulatory') AS prior_ambulatory_2y,
    COUNT_IF(e.encounter_class = 'emergency') AS prior_emergency_2y,
    COUNT_IF(e.encounter_class = 'inpatient') AS prior_inpatient_2y,
    COUNT_IF(e.encounter_class = 'urgentcare') AS prior_urgentcare_2y,
    MAX(CAST(e.start_ts AS date)) AS audit_last_prior_encounter
  FROM cohort c
  LEFT JOIN curated_encounters e
    ON e.patient_id = c.patient_id
   AND CAST(e.start_ts AS date) >= date_add('day', -730, c.index_date)
   AND CAST(e.start_ts AS date) < c.index_date
  GROUP BY c.patient_id
),
cond AS (
  SELECT
    c.patient_id,
    MAX(CASE WHEN x.code = '714628002' THEN 1 ELSE 0 END) AS prior_prediabetes,
    COUNT(DISTINCT CASE WHEN x.resolved_date IS NULL OR x.resolved_date >= c.index_date
                        THEN x.code END) AS active_conditions_at_index,
    MAX(x.onset_date) AS audit_last_prior_condition
  FROM cohort c
  LEFT JOIN curated_conditions x
    ON x.patient_id = c.patient_id
   AND x.onset_date < c.index_date
  GROUP BY c.patient_id
),
meds AS (
  SELECT
    c.patient_id,
    COUNT(DISTINCT m.code) AS active_medications_at_index,
    MAX(CAST(m.start_ts AS date)) AS audit_last_med_start
  FROM cohort c
  LEFT JOIN curated_medications m
    ON m.patient_id = c.patient_id
   AND CAST(m.start_ts AS date) < c.index_date
   AND (m.stop_ts IS NULL OR CAST(m.stop_ts AS date) >= c.index_date)
  GROUP BY c.patient_id
),
labs AS (
  SELECT patient_id, code, value_numeric, obs_date
  FROM (
    SELECT
      c.patient_id,
      o.code,
      o.value_numeric,
      CAST(o.observed_ts AS date) AS obs_date,
      ROW_NUMBER() OVER (PARTITION BY c.patient_id, o.code ORDER BY o.observed_ts DESC) AS rn
    FROM cohort c
    JOIN curated_observations o
      ON o.patient_id = c.patient_id
     AND o.code IN ('4548-4', '39156-5', '8480-6', '33914-3')
     AND o.value_numeric IS NOT NULL
     AND CAST(o.observed_ts AS date) >= date_add('day', -1095, c.index_date)
     AND CAST(o.observed_ts AS date) <= c.index_date
  )
  WHERE rn = 1
),
lab_wide AS (
  SELECT
    patient_id,
    MAX(CASE WHEN code = '4548-4' THEN value_numeric END) AS hba1c_latest,
    MAX(CASE WHEN code = '39156-5' THEN value_numeric END) AS bmi_latest,
    MAX(CASE WHEN code = '8480-6' THEN value_numeric END) AS sbp_latest,
    MAX(CASE WHEN code = '33914-3' THEN value_numeric END) AS egfr_latest,
    MAX(obs_date) AS audit_last_lab_date
  FROM labs
  GROUP BY patient_id
)
SELECT
  c.patient_id,
  c.index_date,
  c.age_at_index,
  c.gender,
  enc.prior_ambulatory_2y,
  enc.prior_emergency_2y,
  enc.prior_inpatient_2y,
  enc.prior_urgentcare_2y,
  cond.prior_prediabetes,
  cond.active_conditions_at_index,
  meds.active_medications_at_index,
  lab_wide.hba1c_latest,
  lab_wide.bmi_latest,
  lab_wide.sbp_latest,
  lab_wide.egfr_latest,
  enc.audit_last_prior_encounter,
  cond.audit_last_prior_condition,
  meds.audit_last_med_start,
  lab_wide.audit_last_lab_date
FROM cohort c
JOIN enc ON enc.patient_id = c.patient_id
JOIN cond ON cond.patient_id = c.patient_id
JOIN meds ON meds.patient_id = c.patient_id
LEFT JOIN lab_wide ON lab_wide.patient_id = c.patient_id;
