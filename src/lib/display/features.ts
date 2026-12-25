import type { Provenance } from "@/lib/features/build";
import { formatDate } from "@/lib/fhir/format";
import type { FeatureName, Features } from "@/lib/model/schema";

export interface FeatureRow {
  label: string;
  value: string;
  /** Resource type and date behind the value. */
  source: string;
}

export const NOT_MEASURED = "Not measured in the 3 years before diagnosis";

const LAB_UNITS = {
  hba1c_latest: "%",
  bmi_latest: " kg/m²",
  sbp_latest: " mmHg",
  egfr_latest: " mL/min/1.73 m²",
} as const;

const VISITS = "visits in the 2 years before diagnosis";
const LABELS: Record<FeatureName, string> = {
  age_at_index: "Age at diagnosis",
  gender: "Gender",
  prior_ambulatory_2y: `Ambulatory ${VISITS}`,
  prior_emergency_2y: `Emergency ${VISITS}`,
  prior_inpatient_2y: "Inpatient stays in the 2 years before diagnosis",
  prior_urgentcare_2y: `Urgent care ${VISITS}`,
  prior_prediabetes: "Prediabetes recorded before diagnosis",
  active_conditions_at_index: "Active conditions at diagnosis",
  active_medications_at_index: "Active medications at diagnosis",
  hba1c_latest: "Latest HbA1c",
  bmi_latest: "Latest body mass index",
  sbp_latest: "Latest systolic blood pressure",
  egfr_latest: "Latest eGFR (kidney function)",
};

/** Describes one model input in words: what it is, its value, and where it came from. */
export function describeFeature(
  name: FeatureName,
  features: Features,
  provenance: Provenance,
): FeatureRow {
  return {
    label: LABELS[name],
    value: valueText(name, features),
    source: sourceText(name, provenance),
  };
}

function valueText(name: FeatureName, features: Features): string {
  switch (name) {
    case "age_at_index":
      return `${features.age_at_index} years`;
    case "gender":
      return features.gender === "F" ? "Female" : "Male";
    case "prior_prediabetes":
      return features.prior_prediabetes ? "Yes" : "No";
    case "hba1c_latest":
    case "bmi_latest":
    case "sbp_latest":
    case "egfr_latest": {
      const value = features[name];
      return value === null ? NOT_MEASURED : `${value}${LAB_UNITS[name]}`;
    }
    default:
      return String(features[name]);
  }
}

function sourceText(
  name: FeatureName,
  { resourceType, items }: Provenance,
): string {
  if (name === "gender") return "Patient record";
  if (name === "age_at_index") {
    return `Patient record, born ${formatDate(items[0]?.date)}`;
  }
  if (items.length === 0) return `No matching ${resourceType} records`;
  const latest = items.reduce((a, b) => (b.date > a.date ? b : a));
  if (items.length === 1) return `${resourceType}, ${formatDate(latest.date)}`;
  return `${items.length} ${resourceType} records, latest ${formatDate(latest.date)}`;
}
