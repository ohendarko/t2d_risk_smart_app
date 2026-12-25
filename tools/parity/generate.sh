#!/bin/bash
# Generates about 2,000 synthetic people as BOTH CSV (what the model trained on) and FHIR R4
# (what the app reads). Seeds and reference date match scripts/generate_data.sh in
# github.com/ohendarko/synthea-acute-care-risk.
#
#   SYNTHEA_JAR=tools/synthea-with-dependencies.jar tools/parity/generate.sh
#
# To check the rules on people they were not developed on, use another seed and folder:
#
#   SEED=7 POPULATION=1000 OUT_DIR=tools/parity/data/holdout tools/parity/generate.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

SYNTHEA_JAR="${SYNTHEA_JAR:-tools/synthea-with-dependencies.jar}"
OUT_DIR="${OUT_DIR:-tools/parity/data}"
# Synthea v4.0.0, as published at github.com/synthetichealth/synthea/releases.
EXPECTED_SHA256="ed43c20ad40ba5c3bc724503a5af032715fe3c491620b766148e7c2361e6ecc1"

if [ ! -f "$SYNTHEA_JAR" ]; then
  echo "No Synthea jar at $SYNTHEA_JAR. Download synthea-with-dependencies.jar (v4.0.0)." >&2
  exit 1
fi
if ! echo "$EXPECTED_SHA256 *$SYNTHEA_JAR" | sha256sum --check --status; then
  echo "Warning: $SYNTHEA_JAR is not v4.0.0, so the people generated may differ." >&2
fi
# Synthea adds to an existing folder, which would mix two runs.
if [ -e "$OUT_DIR/fhir" ] || [ -e "$OUT_DIR/csv" ]; then
  echo "$OUT_DIR already holds a generated population. Remove it first to regenerate." >&2
  exit 1
fi

# Synthea starts one worker per core, each holding a whole patient in memory. Fewer workers
# keep a laptop usable; the seeds make the people the same either way.
nice -n 10 java "-Xmx${SYNTHEA_HEAP:-2500m}" "-XX:ActiveProcessorCount=${SYNTHEA_THREADS:-4}" \
  -jar "$SYNTHEA_JAR" \
  -p "${POPULATION:-2000}" \
  -s "${SEED:-42}" \
  -cs 42 \
  -r 20261201 \
  --exporter.baseDirectory "$OUT_DIR" \
  --exporter.years_of_history 0 \
  --exporter.csv.export true \
  --exporter.csv.included_files "patients.csv,encounters.csv,conditions.csv,observations.csv,medications.csv" \
  --exporter.fhir.export true \
  --exporter.hospital.fhir.export false \
  --exporter.practitioner.fhir.export false \
  Massachusetts
