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
