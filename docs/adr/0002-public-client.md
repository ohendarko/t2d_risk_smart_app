# ADR 0002: A public browser client with PKCE

Status: accepted · 2026-12-25

## Context

The app needs a token that can search many patients, so it uses a SMART **provider standalone
launch** with `user/` scopes. The code runs in the browser, and anything in a browser can be
read by its user, so the app cannot keep a client secret.

## Decision

- Register as a **public client** and require **PKCE** (`pkceMode: "required"`). The app sends
  a hash of a one-time value when sign-in starts and the value itself when it asks for the
  token, so a stolen authorization code is useless on its own.
- Request read and search scopes only (`.rs`), for the five resource types the app uses. Do
  not request `offline_access`, so there is no refresh token to steal.
- Leave the **token in `sessionStorage`**, where `fhirclient` puts it. It belongs to one tab
  and is gone when the tab closes. Signing out clears it and reloads the app, which also
  removes patient data from memory.
- Check for a live token before trusting a stored session. An abandoned sign-in leaves state
  behind without a token.

## Consequences

- Any script running on the page could read the token. The app loads no third-party scripts,
  which lowers the risk but does not remove it.
- Refreshing a page keeps the clinician signed in. Opening a new tab needs a new sign-in.
- Signing out clears this app only. It does not end the clinician's session at the FHIR server.
- The route guard is a convenience, not a security control. The FHIR server decides what the
  token may read.

## What a production version would change

- A **confidential client on the server**: the server holds the secret or private key and makes
  the FHIR calls, and the browser gets only an **`httpOnly`, `Secure`, `SameSite` cookie**.
- A real app registration at each hospital, with exact redirect URLs and approved scopes.
- Token revocation at sign-out, idle timeout, audit logging of record access, and a strict
  Content Security Policy.
- Moving FHIR calls to the server would bring patient data onto it, so hosting, logging and
  agreements would all need to meet health-data rules.
