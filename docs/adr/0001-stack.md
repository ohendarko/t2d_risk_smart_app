# ADR 0001: Next.js, fhirclient in the browser, and a server route for the model

Status: accepted · 2026-12-25

## Context

The app signs a clinician in through SMART on FHIR, reads one patient's record and asks an
existing model on AWS Lambda for a risk. It handles health data (synthetic here, but built as
if it mattered), is maintained by one person, and must be easy to run and review.

## Decision

- **Next.js App Router with strict TypeScript.** One project holds the pages and the single
  server endpoint we need, and it deploys to Vercel without extra infrastructure.
- **`fhirclient` in the browser.** It is the SMART team's own client. It handles discovery,
  PKCE, the token exchange and FHIR paging, which are easy to get subtly wrong by hand.
- **A server route for the model call.** The browser posts the 13 features to `/api/predict`,
  which validates them and forwards them. ADR 0004 covers it in detail.
- **Zod and Vitest.** Zod states the model contract as code. Vitest tests the rules quickly
  with no browser.

## Consequences

- Patient records go from the FHIR server to the browser only. Our server never sees them, so
  it has nothing to store, log or leak.
- Pages that need the FHIR client render in the browser, not on the server. They show a
  loading state first.
- The access token lives in the browser, a trade-off covered in ADR 0002.
- The project's Next.js config enables Cache Components. Nothing is cached unless a function
  says `use cache`, and pages keep their state when hidden, so screens that show a risk must
  clear it explicitly.
