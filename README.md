# T2D Risk SMART

A SMART on FHIR app for clinicians. It signs in to a FHIR server, finds a patient, and estimates
their risk of an emergency or inpatient visit in the 12 months after a new type 2 diabetes
diagnosis, showing every input behind the number. The model was trained on CSV data, and the app
reads FHIR, so the project
[proves that both build the same inputs](docs/parity-report.md): 12 of the 13 match for at least
99% of patients.

> **Synthetic-data demonstration. Not for clinical use.**

## Demo

**Live demo:** _link to be added after deployment_

| Screen | Screenshot |
| --- | --- |
| Sign in | _to be added_ |
| Patient list | _to be added_ |
| Patient page and eligibility | _to be added_ |
| Risk result and inputs | _to be added_ |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    A["Sign in<br/>/launch, /callback"] --> B["Patient list<br/>/patients"]
    B --> C["Patient page<br/>eligibility check"]
    C -->|Predict risk| D["Fetch record,<br/>build 13 inputs"]
    D --> E["Risk result<br/>and sources"]
  end
  S[("SMART Health IT<br/>FHIR R4 sandbox")]
  P["Next.js server route<br/>/api/predict"]
  M["Risk model<br/>FastAPI on AWS Lambda"]
  A <-->|OAuth 2.0 with PKCE| S
  B <-->|search| S
  C <-->|read| S
  D <-->|read| S
  D -->|13 values only| P
  P --> M
  M -->|risk| P
  P -->|risk| E
```

Patient records go from the FHIR server to the browser and no further. The server route accepts
exactly 13 values and refuses anything else, such as a name or an id.

## How the inputs are built, and checked

A model fed slightly different inputs from those it was trained on still returns a number, just
the wrong one. To rule that out, the same synthetic people were exported as both CSV and FHIR.
The training SQL ran on the CSV, the app's own code ran on the FHIR, and the results were compared
patient by patient.

| Check, on 173 cohort patients | Exact match |
| --- | ---: |
| Cohort membership and index date | 100% |
| 11 of the 13 features | 100% |
| `prior_ambulatory_2y` | 99.4% |
| `active_medications_at_index` | 84.9% |

FHIR does not record when a prescription ended, so that count is partly inferred. The remaining
differences changed the risk by at most 0.62 percentage points. On 83 cohort patients from a
second population, 12 features matched for everyone and medications for 84.3%.

The first run was very different: only 7.5% to 16.1% of patients matched on three of the four labs,
and 17% of index dates were a day out.
[ADR 0003](docs/adr/0003-feature-parity.md) explains what was wrong and how it was fixed.

- [Feature mapping](docs/feature-mapping.md): each input's rule and FHIR source
- [Parity report](docs/parity-report.md): every match rate, with example mismatches

## Decisions

- [ADR 0001](docs/adr/0001-stack.md): Next.js, with `fhirclient` in the browser and one server route
- [ADR 0002](docs/adr/0002-public-client.md): a public browser client with PKCE, and what production would change
- [ADR 0003](docs/adr/0003-feature-parity.md): how feature parity was measured, and the remaining gaps
- [ADR 0004](docs/adr/0004-model-proxy.md): why the model is called through a server route

## Limitations

- **Synthetic data only.** The patients are made up, and the model learned how the Synthea
  simulator produces visits, not how real patients behave.
- **Modest accuracy.** The [model card](docs/reference/model_card.md) reports a holdout AUROC of
  0.680 (95% CI 0.629 to 0.730), one simulated state, and no external validation.
- **The prediction date is the diagnosis date, not today.** Patients without a dated diagnosis,
  or without two years of history before it, are not scored.
- **Parity is shown for Synthea v4.0.0.** The sandbox holds data from older versions, where it
  cannot be measured.
- **The access token lives in the browser.** That is fine for a sandbox, but not for a hospital.
- **Page addresses include patient ids and search terms**, so the app's own web server sees them
  when a page loads. A real deployment should avoid that.

## Run it locally

Needs Node 22.18 or newer.

1. Create `.env.local`. At [launch.smarthealthit.org](https://launch.smarthealthit.org), choose
   **Provider Standalone Launch** and **R4**, and copy the FHIR server URL:

   ```
   MODEL_API_URL=<base URL of the model API>
   NEXT_PUBLIC_FHIR_ISS=<FHIR server URL from the launcher>
   ```

2. Run `npm install`, then `npm run dev`, and open <http://localhost:3000>.

The model may need a few seconds to wake up. If the first prediction times out, try again.

## Run the tests

```bash
npm run lint
npm run typecheck
npm test                  # no network needed
RUN_CONTRACT=1 npm test   # also calls the live model API
```

## Run the parity harness

Needs Java 17 or newer, Python 3, about 25 GB of free disk space, and the
[Synthea v4.0.0 jar](https://github.com/synthetichealth/synthea/releases/tag/v4.0.0) saved as
`tools/synthea-with-dependencies.jar`. In Bash:

```bash
python -m venv tools/parity/.venv
source tools/parity/.venv/bin/activate   # Windows: source tools/parity/.venv/Scripts/activate
pip install duckdb

tools/parity/generate.sh                 # several minutes
python tools/parity/reference.py         # training SQL on the CSV
npx tsx tools/parity/app_side.ts         # app code on the FHIR
python tools/parity/compare.py           # writes docs/parity-report.md
```

`compare.py --risk` also measures the effect on the risk. It needs `MODEL_API_URL` in the
environment.

## Credits

- [Smart-FHIR](https://github.com/ohendarko/Smart-FHIR), the starter that inspired this app
- [fhirclient](https://docs.smarthealthit.org/client-js/), the SMART JavaScript client
- [Synthea](https://github.com/synthetichealth/synthea), the synthetic patient generator
- [synthea-acute-care-risk](https://github.com/ohendarko/synthea-acute-care-risk), the model

MIT licensed. See [LICENSE](LICENSE).
