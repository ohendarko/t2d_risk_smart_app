# Build log

Working record of Stages 1 to 9 of `build-plan.md`. To resume: read `CLAUDE.md`,
`build-plan.md` (repo root, gitignored) and this file, then continue from the first stage
below that is not marked done. One local commit per stage, on `main`; never push.

Pre-approved dependencies: zod, fhirclient, vitest, tsx (dev), duckdb in
`tools/parity/.venv`. Nothing else.

## Stage 1: Scaffold and tooling (done)

- **Files:** `package.json`, `package-lock.json`, `vitest.config.mts`, `tests/setup.test.ts`,
  `src/lib/site.ts`, `src/lib/*/README.md`, `src/app/{layout,page,globals}`,
  `src/app/launch/page.tsx`, `src/components/SiteHeader.tsx`, ADR 0001, `README.md`.
  Removed the scaffold's unused `public/*.svg`.
- **Checks:** lint, typecheck and test pass (1 test).
- **Decisions I made**
  - `@types/node` moved from 20 to 22, because Vitest 5 requires it.
  - The `@/` alias is set in `vitest.config.mts` directly, so no plugin is needed.
  - One light theme, no dark mode, so contrast only has to be right once.
  - The app has one shared name and notice in `src/lib/site.ts`.
  - The uncommitted `.gitignore` edit (ignoring `CLAUDE.md` and `build-plan.md`) is in this
    commit.
- **Left undone:** nothing.

## Stage 2: SMART clinician sign-in (done)

- **Files:** `src/lib/smart/{config,session,useSession,clinician}.ts`,
  `src/lib/fhir/{types,format}.ts` (types and `displayName` brought forward from Stage 3),
  `src/components/{SiteHeader,SessionGuard,ErrorPanel}.tsx`,
  `src/app/{launch,callback,patients}/page.tsx`, `src/app/patients/layout.tsx`, ADR 0002,
  `tests/smart/session.test.ts`, `tests/fhir/format.test.ts`.
- **Checks:** lint, typecheck and test pass (17 tests).
- **Scopes:** the sandbox advertises `permission-v2`, and its authorize endpoint accepts the
  v2 scopes and sends the browser on to the sign-in page. No switch to v1 was needed. The full
  sign-in still needs your manual test.
- **Decisions I made**
  - PKCE is `required`, not "if supported".
  - Signing out does a full page load, because Next.js otherwise keeps recent pages, with
    patient details, alive in memory.
  - A stored session counts as signed in only with an unexpired token. fhirclient alone would
    accept an abandoned sign-in.
- **Left undone:** nothing.

## Stage 3: Patient list (done)

- **Files:** `src/lib/fhir/{codes,errors,patients,format}.ts`,
  `src/components/FhirErrorPanel.tsx`, `src/components/patients/*`,
  `src/app/patients/page.tsx`, `src/app/patients/[id]/page.tsx` (placeholder),
  `tests/fhir/{patients,format}.test.ts`.
- **Checks:** lint, typecheck and test pass (39 tests).
- **Checked against the open sandbox endpoint (no sign-in):** 703 patients in total, 72 with
  type 2 diabetes over 3 pages and no duplicates; `name=smi` finds 2.
- **Decisions I made**
  - Card links are not prefetched. Next.js would otherwise send the id of every listed
    patient to the app's own server.
  - "Back to patients" remembers the search in memory, not in the patient page's URL, for the
    same reason. After a reload of the patient page it returns to the full list.
  - Error messages never repeat the request URL, because it contains patient ids.
  - Ages follow Athena's year rule, so someone born on 29 February has a birthday on
    28 February in other years. This is from my knowledge of Athena, not tested against it.
- **Known limit, from the planned URLs:** opening `/patients/<id>`, or reloading
  `/patients?q=<name>`, sends that id or search term to the app's own web server as part of
  the page address. A real deployment should avoid that.

## Stage 4: Patient page and eligibility (done)

- **Files:** `src/lib/features/{dates,eligibility}.ts`, `src/lib/fhir/patient.ts`,
  `src/lib/fhir/codes.ts` (`hasCode`), `src/components/useLoad.ts`,
  `src/components/patient/{PatientView,EligibilitySection,PredictSection}.tsx`,
  `src/app/patients/[id]/page.tsx`, `tests/features/eligibility.test.ts`,
  `tests/fhir/patient.test.ts`.
- **Checks:** lint, typecheck and test pass (59 tests, 12 of them for eligibility).
- **Decisions I made**
  - If a patient has several type 2 diabetes entries and one has no date, the earliest dated
    one is the index date. SQL `MIN` does the same.
  - Rules that need a diagnosis date show "Not met: cannot be checked" when there is none.
  - An id with characters FHIR does not allow shows "Patient not found" and is never requested.

## Stage 5: FHIR to model features (done)

- **Files:** `src/lib/fhir/{record,codes}.ts`, `src/lib/features/{build,encounterClass}.ts`,
  `src/lib/model/schema.ts`, `src/components/patient/{PredictSection,EligibilitySection}.tsx`,
  `tests/fixtures/fhir.ts`, `tests/features/{build,encounterClass}.test.ts`,
  `tests/model/schema.test.ts`, `tests/fhir/record.test.ts`, `package.json` (`tsx`, used from
  Stage 6 on).
- **Checks:** lint, typecheck and test pass (114 tests).
- **Checked against the open sandbox endpoint (no sign-in):** of 72 patients with type 2
  diabetes, 41 are eligible and all 41 produce valid inputs. The other 31 have less than two
  years of history. Fetching a record takes about 1 to 2 seconds. Many eligible patients were
  diagnosed decades ago and have no labs in the window.
- **PARITY, provisional:** (1) visit class comes from `Encounter.class` plus `Encounter.type`;
  (2) a prescription counts as active only if its status is `active`. Stage 6 settles both.
- **Decisions I made**
  - Systolic pressure is also read from panel `55284-4`. The spec names only `85354-9`, but
    nearly all sandbox readings use the older code.
  - Searches are a day or more wider than the rules, and lab searches also stop just after the
    index date, which avoids downloading decades of later results.
  - A gender other than male or female, or a lab outside the model's range, stops the
    prediction with a message naming the input. It is never replaced with a guess.

## Stage 6: Parity test (done)

- **Files:** `tools/parity/{generate.sh,reference.py,app_side.ts,compare.py,make_golden.ts}`,
  `docs/parity-report.md`, ADR 0003, `tests/features/golden.test.ts`,
  `tests/fixtures/golden/` (10 patients, 355 KB), changes to `src/lib/features/`
  (`encounterClass.ts`, new `medications.ts`, `dates.ts`, `build.ts`, `eligibility.ts`) and
  `src/lib/fhir/` (`record.ts`, new `references.ts`).
- **Checks:** lint, typecheck and test pass. Six rules were each broken on purpose (such as
  730 to 731 days), and the tests failed every time.
- **Match rates:** cohort, index date and 11 features 100%; `prior_ambulatory_2y` 99.4%;
  `active_medications_at_index` 84.9%. On a second population (seed 7, 83 cohort patients) every
  feature is at 100% except medications, at 84.3%. The remaining differences change the risk by
  0.62 percentage points at most.
- **Runs:** first run: index date 82.6%, ambulatory 29.4%, inpatient 97.1%, urgent care 98.8%,
  medications 52.6%, labs 7.5% to 83.8%. After written condition dates and one-decimal labs:
  index date and all labs 100%. After the visit and medication rules: the final rates above.
- **Decisions I made**
  - **This departs from the Stage 5 prompt:** condition dates are not converted to UTC. The
    training SQL did not convert them, and doing so moved 17% of index dates by a day.
  - Both PARITY questions are settled; ADR 0003 has the rules and the evidence.
  - Synthea is pinned to v4.0.0, because the model repo does not say which version it used.
  - Prescriptions are now fetched with no date limit, because later renewals show which drugs
    were being taken at the index date. Prescriptions that point to a separate `Medication`
    resource are followed too.
  - `reference.json` also holds the follow-up flag, so the report covers both the patients the
    app accepts and the exact training cohort.
  - `generate.sh` limits Synthea to 4 threads and 2.5 GB. With its defaults it used nearly all
    the memory on this machine.
- **Left undone:** nothing. `tools/parity/data/` (about 30 GB, gitignored) can be deleted. The
  scripts recreate it.

## Stage 7: Model call through a server route (done)

- **Files:** `src/app/api/{predict,model-info}/route.ts`, `src/lib/model/{api,upstream,client}.ts`,
  `src/components/patient/PredictSection.tsx`, `src/app/globals.css`,
  `docs/reference/predict_body.json` (downloaded from the model repo), ADR 0004,
  `tests/api/`, `tests/model/client.test.ts`, `tests/contract/model.test.ts`.
- **Checks:** lint, typecheck, test and build pass (176 tests, 1 skipped).
- **Contract test:** run once with `RUN_CONTRACT=1` against the live API; it passed (177 tests).
- **Checked in the build output:** the model's address is not in any browser file.
- **Decisions I made**
  - No `runtime` or `revalidate` exports: this project's `cacheComponents` setting forbids
    them. The routes run on Node.js by default, and `/api/model-info` uses `use cache` with a
    one-hour refresh.
  - `/api/model-info` returns only the fields the app shows.
  - The 10-second limit stays as specified, although the model can take more than 20 seconds to
    wake after a quiet spell. The first prediction may then say "The model took too long to
    answer. Try again."
  - Tailwind now looks for class names in `src/` only. It was scanning the whole project, and
    with the parity data present the build ran out of memory. If that ever returns, delete
    `.next` once: an old build cache can keep the wider scan.

## Stage 8: Risk result screen (done)

- **Files:** `src/lib/display/{risk,features}.ts`, `src/lib/model/cohort.ts`,
  `src/components/patient/{PredictSection,ProgressSteps,RiskResult}.tsx`,
  `src/lib/smart/session.ts`, `tests/display/`, `tests/smart/session.test.ts`.
- **Checks:** lint, typecheck, test and build pass (190 tests, 1 skipped).
- **Checked in a real browser:** the built app was driven in headless Chrome with a stand-in
  session against the sandbox's open endpoint, so everything except the sign-in itself was
  exercised. Search, filter, "Load more" (48 cards, no duplicates), Back restoring the search,
  an ineligible patient, a prediction by keyboard only, a patient with no labs, the offline
  message, the result being gone after leaving the page, and sign-out all worked. For a
  prediction, the only data sent to the app's server was the 13 inputs. No console errors.
- **Decisions I made**
  - After a 401, fhirclient drops the token and sends later requests without one. The app now
    refuses to send them and keeps asking for a new sign-in. The browser check found this.
  - The result also says "This is an estimate as of the diagnosis date, not as of today",
    because many sandbox diagnoses are decades old.
  - Both comparison bars use a fixed 0 to 100% scale, so patients can be compared fairly.
  - The base rate is one constant, and a test checks it against the model card.
  - The card scrolls into view when ready, so the notice is visible. Focus stays on the button.
  - A note under the inputs says that active medications are partly inferred.

## Stage 9: CI, deployment readiness and README (done)

- **Files:** `.github/workflows/ci.yml`, `README.md`, `docs/feature-mapping.md`, `LICENSE`.
- **Checks:** lint, typecheck, test and build pass (190 tests, 1 skipped). The CI steps were also
  run on a clean export of the repo with a fresh `npm ci`, no `.env.local`, and made-up values
  for `MODEL_API_URL` and `NEXT_PUBLIC_FHIR_ISS`. All passed. The workflow itself has not run on
  GitHub yet.
- **Build needs:** only those two variables, plus internet access, because `next/font` downloads
  the Geist font during the build.
- **Decisions I made**
  - `docs/feature-mapping.md` is new. The README has to link to the mapping, and the build plan
    that contains it is not in git.
  - The name in `LICENSE` is now "Kwadwo Ohene Darko".
- **Left for you:** deployment, the demo link and the screenshots.

## Fix: "No patients were found" after sign-in

- **Reported:** `/patients` was empty straight after sign-in, and a refresh fixed it.
- **Cause:** `fetchPage` in `src/lib/fhir/patients.ts` read every successful answer without
  patients as "zero patients", including an error document and an empty page with a "next" link.
  Both reproduce the report against a stand-in SMART server. Which one the sandbox sent is not
  known: 18 fresh searches there all came back normal.
- **Ruled out:** a race between `/callback` and `/patients`. Six timings and routes that complete
  sign-in listed patients on both the dev and the production build.
- **Fix:** such answers are asked again, up to three requests, and then shown as "Could not load
  patients". An empty list needs no entries, no next link and no count above zero.
- **Also:** the logic of `useSession` moved into `watchSession` in `session.ts`, so tests can
  cover "signed out, then signed in" without a browser.

## Fix: the list filled with "Name not recorded"

- **Reported:** every card on `/patients` read "Name not recorded".
- **Cause:** the public sandbox is open to writes, and test tools add blank Patients to it. On
  2026-12-26 it held 900 patients, 199 of them with no name and no birth date. An unfiltered
  search returned 16 of those in its first 24. The numbers change by the hour.
- **Fix**
  - "Type 2 diabetes only" is on unless the address has `t2d=0`. None of the 77 patients it
    found were blank.
  - Records with no name and no birth date are hidden, and the page says how many.
  - Searches use `_sort=family`. Paging through all 900 lost and repeated nobody, and every blank
    record came after the 701 others. `_sort=_lastUpdated` left some real records behind them.

## Manual tests

These need a real sign-in, a deployment or a person's judgement.

**Sign-in (run `npm run dev` first)**

1. Open `/`, choose Sign in, sign in at the sandbox, and check that you land on `/patients` with
   the clinician's name in the header.
2. In the Network tab, find the redirect to `authorize`. Check that it has a `code_challenge` and
   the scopes ending in `.rs`.
3. Refresh `/patients`: you should stay signed in.
4. Sign out: you should return to `/`, and opening `/patients` should send you back to `/`.
5. Start signing in and cancel at the sandbox: you should see a readable error.

**Main flow, signed in**

6. Check that "Type 2 diabetes only" is already ticked. Type a surname, then clear it, and use
   "Load more". On 2026-12-26 the filter gave 77 patients. Untick it and check that the list grows.
7. Open an eligible patient and predict. About 41 of the 72 are eligible. Try three patients and
   check that the risks differ and every input is explained.
8. Check the `/api/predict` request in the Network tab: it should hold the 13 values and nothing
   else.
9. Refresh after a prediction: the result should be gone.
10. Use only the keyboard: Tab to Predict risk, press Enter, and read the result. If you can, repeat
    with a screen reader.
11. After the model has been idle, the first prediction may say it took too long. Check that Try
    again works.
12. Leave the app open for more than an hour, then search: it should ask you to sign in again.

**After deploying to Vercel**

13. Check that CI is green on GitHub.
14. Set `MODEL_API_URL` and `NEXT_PUBLIC_FHIR_ISS` for Production and Preview. Then sign in, search,
    predict and sign out on the live URL.
15. Run a Lighthouse accessibility check on the patient page.
16. Add the demo link and screenshots to `README.md`.
