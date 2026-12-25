-- One row per patient with type 2 diabetes, with a flag per eligibility rule.
-- Data end 2026-12-01 = the Synthea reference date in scripts/generate_data.sh.
CREATE TABLE cohort_candidates
WITH (format = 'PARQUET', write_compression = 'SNAPPY',
      external_location = 's3://${DATA_BUCKET}/${PREFIX}derived/cohort_candidates/')
AS
WITH t2d AS (
  SELECT patient_id, MIN(onset_date) AS index_date
  FROM curated_conditions
  WHERE code = '44054006'
  GROUP BY patient_id
),
cf_diabetes AS (
  SELECT DISTINCT patient_id FROM curated_conditions WHERE code = '427089005'
),
first_seen AS (
  SELECT patient_id, MIN(CAST(start_ts AS date)) AS first_encounter_date
  FROM curated_encounters
  GROUP BY patient_id
)
SELECT
  t.patient_id,
  t.index_date,
  p.gender,
  date_diff('year', p.birth_date, t.index_date) AS age_at_index,
  cf.patient_id IS NOT NULL AS cf_diabetes,
  date_diff('year', p.birth_date, t.index_date) >= 18 AS adult_at_index,
  COALESCE(f.first_encounter_date <= date_add('day', -730, t.index_date), false)
    AS has_2y_lookback,
  date_add('day', 365, t.index_date) <= DATE '2026-12-01'
    AND (p.death_date IS NULL OR p.death_date > date_add('day', 365, t.index_date))
    AS has_365d_followup
FROM t2d t
JOIN curated_patients p ON p.patient_id = t.patient_id
LEFT JOIN first_seen f ON f.patient_id = t.patient_id
LEFT JOIN cf_diabetes cf ON cf.patient_id = t.patient_id;
