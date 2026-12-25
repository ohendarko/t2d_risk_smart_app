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
