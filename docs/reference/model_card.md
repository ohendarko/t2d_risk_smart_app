# Model card: acute-care risk after type 2 diabetes diagnosis

- Model: `logistic_regression` (package version 0.1.0)
- Intended use: demonstration of a reproducible ML pipeline on synthetic data.
- **Not for clinical use.** Synthea outcomes follow simulator rules.

## Data
- 4,055 adults with new type 2 diabetes (Synthea, full history, ADR-0007).
- Outcome: emergency or inpatient visit within 365 days; 16.2% positive.
- Prediction time: end of the index day (ADR-0006).
- Data hash: `e1d79e799d86bdeb`

## Holdout performance (scored once)
| Metric | Value |
| --- | --- |
| AUROC | 0.680 (95% CI 0.629 to 0.730) |
| AUPRC | 0.339 (baseline 0.162) |
| Brier score | 0.126 |
| Mean predicted vs observed | 0.166 vs 0.162 |

Calibration: see `reports/calibration.png`.

## Limitations
- Synthetic, single simulated state (Massachusetts); no external validation.
- Performance reflects how Synthea generates outcomes, not real clinical risk.
