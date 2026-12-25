import type { ModelInfo } from "@/lib/model/api";

const percent = new Intl.NumberFormat("en-GB", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** 0.1658 -> "16.6%" */
export function formatRisk(risk: number): string {
  return percent.format(risk);
}

/** "0.680 (95% CI 0.629 to 0.730)", written the way the model card writes it. */
export function formatAuroc({ auroc, auroc_ci95 }: ModelInfo["holdout"]): string {
  const [low, high] = auroc_ci95;
  return `${auroc.toFixed(3)} (95% CI ${low.toFixed(3)} to ${high.toFixed(3)})`;
}
