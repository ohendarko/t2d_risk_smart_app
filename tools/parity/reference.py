"""Reference side: the training SQL, ported to DuckDB and run on Synthea's CSV export.

Sources: docs/reference/{cohort_candidates,features}.sql, and sql/curated/*.sql and
sql/cohort/cohort.sql in github.com/ohendarko/synthea-acute-care-risk.

Differences from the Athena SQL, all deliberate:
- date_diff('year') becomes date_sub('year'). DuckDB's date_diff counts new years crossed;
  its date_sub counts whole years, as Athena's date_diff does.
- The follow-up rule is a column, not a filter. The app cannot apply it, so membership is
  compared without it. compare.py also reports the exact training cohort.
- Audit columns are left out: they are never model inputs.

Writes data/reference.json: patient_id -> {index_date, has_365d_followup, features}.
"""

import json
import os
from pathlib import Path

import duckdb

# PARITY_DATA points all three scripts at another population, such as the holdout.
DATA = Path(os.environ.get("PARITY_DATA", Path(__file__).parent / "data"))
FEATURES = [
    "age_at_index", "gender", "prior_ambulatory_2y", "prior_emergency_2y",
    "prior_inpatient_2y", "prior_urgentcare_2y", "prior_prediabetes",
    "active_conditions_at_index", "active_medications_at_index",
    "hba1c_latest", "bmi_latest", "sbp_latest", "egfr_latest",
]

# Encounter, medication and observation times are UTC timestamps in the CSV. Condition dates
# are taken straight from the date text, exactly as the curated SQL does.
CURATED = """
CREATE TABLE curated_patients AS
SELECT Id AS patient_id,
       CAST(NULLIF(BIRTHDATE, '') AS DATE) AS birth_date,
       CAST(NULLIF(DEATHDATE, '') AS DATE) AS death_date,
       NULLIF(GENDER, '') AS gender
FROM raw_patients;

CREATE TABLE curated_conditions AS
SELECT PATIENT AS patient_id,
       CAST(substr("START", 1, 10) AS DATE) AS onset_date,
       CAST(substr(NULLIF("STOP", ''), 1, 10) AS DATE) AS resolved_date,
       CODE AS code
FROM raw_conditions;

-- Only patients with type 2 diabetes can reach the cohort, so the big tables keep only them.
CREATE TABLE t2d_patients AS
SELECT DISTINCT patient_id FROM curated_conditions WHERE code = '44054006';

CREATE TABLE curated_encounters AS
SELECT Id AS encounter_id, PATIENT AS patient_id,
       strptime("START", '%Y-%m-%dT%H:%M:%SZ') AS start_ts,
       ENCOUNTERCLASS AS encounter_class
FROM raw_encounters WHERE PATIENT IN (SELECT patient_id FROM t2d_patients);

CREATE TABLE curated_medications AS
SELECT PATIENT AS patient_id,
       strptime("START", '%Y-%m-%dT%H:%M:%SZ') AS start_ts,
       strptime(NULLIF("STOP", ''), '%Y-%m-%dT%H:%M:%SZ') AS stop_ts,
       CODE AS code
FROM raw_medications WHERE PATIENT IN (SELECT patient_id FROM t2d_patients);

CREATE TABLE curated_observations AS
SELECT PATIENT AS patient_id,
       strptime("DATE", '%Y-%m-%dT%H:%M:%SZ') AS observed_ts,
       CODE AS code,
       CASE WHEN "TYPE" = 'numeric' THEN TRY_CAST("VALUE" AS DOUBLE) END AS value_numeric
FROM raw_observations
WHERE CODE IN ('4548-4', '39156-5', '8480-6', '33914-3')
  AND PATIENT IN (SELECT patient_id FROM t2d_patients);
"""

COHORT = """
CREATE TABLE cohort AS
WITH t2d AS (
  SELECT patient_id, MIN(onset_date) AS index_date
  FROM curated_conditions WHERE code = '44054006' GROUP BY patient_id
),
cf_diabetes AS (
  SELECT DISTINCT patient_id FROM curated_conditions WHERE code = '427089005'
),
first_seen AS (
  SELECT patient_id, MIN(CAST(start_ts AS DATE)) AS first_encounter_date
  FROM curated_encounters GROUP BY patient_id
),
candidates AS (
  SELECT t.patient_id, t.index_date, p.gender,
         date_sub('year', p.birth_date, t.index_date) AS age_at_index,
         cf.patient_id IS NOT NULL AS cf_diabetes,
         date_sub('year', p.birth_date, t.index_date) >= 18 AS adult_at_index,
         COALESCE(f.first_encounter_date <= t.index_date - 730, false) AS has_2y_lookback,
         t.index_date + 365 <= DATE '2026-12-01'
           AND (p.death_date IS NULL OR p.death_date > t.index_date + 365)
           AS has_365d_followup
  FROM t2d t
  JOIN curated_patients p ON p.patient_id = t.patient_id
  LEFT JOIN first_seen f ON f.patient_id = t.patient_id
  LEFT JOIN cf_diabetes cf ON cf.patient_id = t.patient_id
)
SELECT patient_id, index_date, gender, age_at_index, has_365d_followup
FROM candidates
WHERE NOT cf_diabetes AND adult_at_index AND has_2y_lookback;
"""

FEATURE_SQL = """
CREATE TABLE features AS
WITH enc AS (
  SELECT c.patient_id,
    COUNT(*) FILTER (e.encounter_class = 'ambulatory') AS prior_ambulatory_2y,
    COUNT(*) FILTER (e.encounter_class = 'emergency') AS prior_emergency_2y,
    COUNT(*) FILTER (e.encounter_class = 'inpatient') AS prior_inpatient_2y,
    COUNT(*) FILTER (e.encounter_class = 'urgentcare') AS prior_urgentcare_2y
  FROM cohort c
  LEFT JOIN curated_encounters e
    ON e.patient_id = c.patient_id
   AND CAST(e.start_ts AS DATE) >= c.index_date - 730
   AND CAST(e.start_ts AS DATE) < c.index_date
  GROUP BY c.patient_id
),
cond AS (
  SELECT c.patient_id,
    MAX(CASE WHEN x.code = '714628002' THEN 1 ELSE 0 END) AS prior_prediabetes,
    COUNT(DISTINCT CASE WHEN x.resolved_date IS NULL OR x.resolved_date >= c.index_date
                        THEN x.code END) AS active_conditions_at_index
  FROM cohort c
  LEFT JOIN curated_conditions x
    ON x.patient_id = c.patient_id AND x.onset_date < c.index_date
  GROUP BY c.patient_id
),
meds AS (
  SELECT c.patient_id, COUNT(DISTINCT m.code) AS active_medications_at_index
  FROM cohort c
  LEFT JOIN curated_medications m
    ON m.patient_id = c.patient_id
   AND CAST(m.start_ts AS DATE) < c.index_date
   AND (m.stop_ts IS NULL OR CAST(m.stop_ts AS DATE) >= c.index_date)
  GROUP BY c.patient_id
),
labs AS (
  SELECT patient_id, code, value_numeric FROM (
    SELECT c.patient_id, o.code, o.value_numeric,
      ROW_NUMBER() OVER (PARTITION BY c.patient_id, o.code ORDER BY o.observed_ts DESC) AS rn
    FROM cohort c
    JOIN curated_observations o
      ON o.patient_id = c.patient_id
     AND o.value_numeric IS NOT NULL
     AND CAST(o.observed_ts AS DATE) >= c.index_date - 1095
     AND CAST(o.observed_ts AS DATE) <= c.index_date
  ) WHERE rn = 1
),
lab_wide AS (
  SELECT patient_id,
    MAX(CASE WHEN code = '4548-4' THEN value_numeric END) AS hba1c_latest,
    MAX(CASE WHEN code = '39156-5' THEN value_numeric END) AS bmi_latest,
    MAX(CASE WHEN code = '8480-6' THEN value_numeric END) AS sbp_latest,
    MAX(CASE WHEN code = '33914-3' THEN value_numeric END) AS egfr_latest
  FROM labs GROUP BY patient_id
)
SELECT c.*, enc.* EXCLUDE (patient_id), cond.* EXCLUDE (patient_id),
       meds.* EXCLUDE (patient_id), lab_wide.* EXCLUDE (patient_id)
FROM cohort c
JOIN enc USING (patient_id)
JOIN cond USING (patient_id)
JOIN meds USING (patient_id)
LEFT JOIN lab_wide USING (patient_id);
"""


def main() -> None:
    con = duckdb.connect()
    con.execute("SET memory_limit = '1GB'")
    con.execute("SET threads = 4")
    for table in ["patients", "encounters", "conditions", "medications", "observations"]:
        path = (DATA / "csv" / f"{table}.csv").as_posix()
        # Every column as text, as Athena's OpenCSVSerde reads them.
        con.execute(
            f"CREATE VIEW raw_{table} AS SELECT * FROM "
            f"read_csv('{path}', header = true, all_varchar = true)"
        )
    for script in (CURATED, COHORT, FEATURE_SQL):
        con.execute(script)

    columns = ["patient_id", "index_date", "has_365d_followup", *FEATURES]
    rows = con.execute(
        f"SELECT {', '.join(columns)} FROM features ORDER BY patient_id"
    ).fetchall()
    reference = {
        row[0]: {
            "index_date": row[1].isoformat(),
            "has_365d_followup": row[2],
            "features": dict(zip(FEATURES, row[3:])),
        }
        for row in rows
    }
    people = con.execute("SELECT COUNT(*) FROM curated_patients").fetchall()[0][0]
    t2d = con.execute("SELECT COUNT(*) FROM t2d_patients").fetchall()[0][0]
    (DATA / "reference.json").write_text(
        json.dumps({"people": people, "t2d_patients": t2d, "patients": reference}, indent=1),
        encoding="utf-8",
    )
    print(f"{people} people, {t2d} with type 2 diabetes, {len(reference)} in the cohort")


if __name__ == "__main__":
    main()
