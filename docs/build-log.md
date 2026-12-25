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
