# T2D Risk SMART

A SMART on FHIR app for clinicians. It signs in to a FHIR server, finds a patient, and estimates
their risk of an emergency or inpatient visit in the 12 months after a new type 2 diabetes
diagnosis, showing every input behind the number. The model was trained on CSV data, and the app
reads FHIR, so the project
[proves that both build the same inputs](docs/parity-report.md): 12 of the 13 match for at least
99% of patients.

> **Synthetic-data demonstration. Not for clinical use.**

## Launch the app (for reviewers)

No configuration is needed: the app already knows which sandbox to use.

1. Open **[T2 Risk SMART](https://t2d-risk-smart-app.vercel.app/)**.
2. Choose **Sign in**. The app starts a SMART **provider standalone launch** against the
   [SMART Health IT](https://launch.smarthealthit.org) R4 sandbox, which holds synthetic patients only.
3. At the sandbox, sign in as any practitioner it offers and approve the requested access.
4. You return to **Patients**, with the practitioner's name in the header. The list already shows
   **Type 2 diabetes only**; untick it to see everyone. Search by name if you like, then open a
   patient's card. The sandbox is open to writes, so blank test records (no name and no birth
   date) are hidden, and the page says how many.
5. The patient page shows the patient's details and an eligibility check. On an eligible
   patient, choose **Predict risk**.
6. Success: progress steps, then the estimated risk as a percentage, the training cohort's base
   rate (16.2%) for comparison, the model's version and test accuracy, and a table of all 13
   inputs with the FHIR record each came from.

Not every patient is eligible: the model only applies to adults with a dated type 2 diabetes
diagnosis and two years of history before it. The patient page says which rule fails. The model
runs on AWS Lambda; after a quiet spell the first prediction can time out. Choose **Try again**.

## Demo

**Live demo:** <DEPLOYED_URL>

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

## Credential requirements

### Requirement 1: Working app and clear purpose

- **Who it is for:** clinicians reviewing patients newly diagnosed with type 2 diabetes.
- **Problem:** after a new diagnosis, some patients end up in the emergency department or
  hospital within a year. The app estimates that risk from data already in the record, so a
  clinician can see who may need closer follow-up, and why.
- **What the user can do:** sign in, search a card grid of patients (with a type 2 diabetes
  filter), open a patient, see whether the model applies to them, and predict the risk with
  every input shown and sourced.
- **Beyond the starter app:** the [Smart-FHIR](https://github.com/ohendarko/Smart-FHIR) starter is
  a patient-facing static page that shows one patient's summary. This app is rebuilt in Next.js
  for clinicians: provider standalone launch with user-level scopes, server-side patient search
  with paging and reverse chaining, eligibility checks that mirror the model's training cohort,
  a FHIR-to-feature pipeline checked against the training SQL (parity testing), and a call to a
  machine-learning model through a server route.

### Requirement 2: FHIR data retrieval and use

**Sandbox:** SMART Health IT R4 sandbox (provider standalone launch), synthetic data.

| Resource | Request | Used for | Code |
| --- | --- | --- | --- |
| Practitioner | `client.user.read()` (from `fhirUser`) | Name in the header | `src/lib/smart/clinician.ts` |
| Patient | `Patient?name=...&_count=24&_sort=family`, with `_has:Condition:patient:code=http://snomed.info/sct\|44054006` for the filter (on by default); then `Patient/[id]` | Card grid; patient header | `src/lib/fhir/patients.ts`, `src/lib/fhir/patient.ts` |
| Condition | `Condition?patient=[id]` | Eligibility (type 2 diabetes date, other diabetes types), prediabetes, active conditions | `src/lib/fhir/record.ts`, `src/lib/features/eligibility.ts` |
| Encounter | `Encounter?patient=[id]&date=ge...` | Visits by class in the 2 years before diagnosis; length of history | `record.ts`, `src/lib/features/encounterClass.ts` |
| MedicationRequest, Medication | `MedicationRequest?patient=[id]&_include=MedicationRequest:medication` | Medicines active at diagnosis | `record.ts`, `src/lib/features/medications.ts` |
| Observation | `Observation?patient=[id]&code=http://loinc.org\|4548-4,...&date=ge...` | Latest HbA1c, BMI, systolic blood pressure (including blood pressure panel components) and eGFR | `record.ts`, `src/lib/features/build.ts` |

**How the resources relate:** every clinical resource points to the Patient (`subject` or
`patient`), so each search is limited to the chosen patient's id. Observations point to the
Encounter where they were taken, which helps classify visits. A MedicationRequest may point to a
Medication resource for its drug code, so those are fetched with `_include`.

**How the app uses the responses:** fhirclient follows every page of results. The searches only
narrow what is downloaded; `src/lib/features/build.ts` then applies the exact rules of the training
SQL to build the 13 model inputs, and keeps the source of each value for the result screen.
[Feature mapping](docs/feature-mapping.md) lists every input's rule and FHIR source.

### Requirement 3: SMART workflow and settings

Library: [fhirclient](https://docs.smarthealthit.org/client-js/) (the SMART JavaScript client).
Settings are in `src/lib/smart/config.ts`; the flow is in `src/lib/smart/session.ts`.

| Setting | Value and meaning |
| --- | --- |
| Launch type | **Provider standalone launch.** The app starts itself from `/launch`, and the clinician signs in at the sandbox. No patient is chosen at launch; the clinician picks one in the app, which is why the scopes are user-level. |
| FHIR server (`iss`) | `NEXT_PUBLIC_FHIR_ISS`, the sandbox's provider standalone R4 endpoint. fhirclient reads the server's SMART configuration from `[iss]/.well-known/smart-configuration` to find its authorization and token endpoints. |
| Client ID | `t2d-risk-smart`. It names the app to the authorization server. It is public: it is not a client secret (this browser app has none) and not an access token. |
| Scopes | `openid fhirUser` (who signed in) and `user/Patient.rs`, `user/Condition.rs`, `user/Encounter.rs`, `user/MedicationRequest.rs`, `user/Observation.rs` (read and search those resources for patients this clinician may see). Read only; no `offline_access`. The server may grant fewer; the granted list is in the token response's `scope`. |
| Redirect URI | `/callback`, which fhirclient turns into the full address of this app. The authorization server sends the browser back there with the one-time code. In a real deployment it must exactly match the registered redirect URI, so a code can never be sent to another site. |

**Starting authorization:** `startSignIn()` in `src/lib/smart/session.ts` calls
`FHIR.oauth2.authorize({ clientId, iss, redirectUri, scope, pkceMode: "required" })`. fhirclient
reads the server's SMART configuration, creates a random `state` and a PKCE code verifier, and
sends the browser to the authorization endpoint with the client ID, scopes, redirect URI, `state`,
`aud` (the FHIR server) and `code_challenge`.

**Completing authorization:** the sandbox sends the browser to `/callback?code=...&state=...`.
`completeSignIn()` calls `FHIR.oauth2.ready()`, which checks the `state`, then POSTs the
authorization code and the PKCE code verifier to the token endpoint and receives the access
token. The app checks that a token was issued, then opens `/patients`. Every FHIR request made with
the returned client carries `Authorization: Bearer <access token>`.

**Patient context:** a provider standalone launch has no patient context in the token. The
patient comes from the clinician's choice in the app, and its id is placed in every search.

[ADR 0002](docs/adr/0002-public-client.md) explains the choice of a public browser client with
PKCE, and what a production version would change.

### Requirement 4: Accurate and understandable information

- **The question is stated exactly:** "Estimated risk of an emergency or inpatient visit in the
  12 months after the type 2 diabetes diagnosis on [date]." No low, medium or high labels: the
  model has no validated thresholds. The training cohort's base rate (16.2%) is shown for
  comparison, with the model's version and test AUROC.
- **Every input is shown with its source** (resource type and date).
- **Missing is never shown as absent.** A lab with no result reads "Not measured in the 3 years
  before diagnosis", and the model is told the value is unknown, not zero. A failed request shows
  "Could not load ..." with a Retry button, and never an empty list or "none".
- **The model is not stretched.** Patients outside the training cohort (no dated type 2 diabetes
  diagnosis, under 18, diabetes linked to cystic fibrosis, or less than two years of history) are
  not scored, and the page says which rule failed.
- **Limits of what is shown:** see [Limitations](#limitations), including the medication count,
  which FHIR can only approximate (85% exact agreement with training).

### Requirement 5: Responsible development

- **Synthetic data:** all patients come from the SMART Health IT sandbox or from Synthea. Every
  screen that shows a risk says "Synthetic-data demonstration. Not for clinical use."
- **Secrets:** the app has no client secret (public client with PKCE). The access token stays in
  the browser tab's session storage; it is never sent to the app's server, logged, or committed.
  `.env*` files are ignored by git; configuration lives in Vercel environment variables.
  `MODEL_API_URL` is read only on the server. Only the 13 numeric inputs leave the browser, and
  the server route rejects any other field.
- **Limitations:** listed under [Limitations](#limitations).

### Requirement 6: Kill the Clipboard

Requirement 6: Not applicable. This app is for clinicians, not patients.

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
