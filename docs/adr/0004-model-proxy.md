# ADR 0004: The model is called through a server route

Status: accepted · 2026-12-25

## Context

The risk model is a public, throttled FastAPI service on AWS Lambda. The browser holds the
patient's record and builds the 13 inputs. The model API sends no CORS headers, so a browser
on another domain cannot call it.

## Decision

The browser posts the 13 inputs to this app's `/api/predict`. That route:

- accepts exactly the 13 fields, within the ranges the model accepts. Any other field, such as
  a name or an id, is refused with a 400 and **nothing is sent on**;
- forwards only the validated values, with a 10-second limit;
- turns each model failure into a short message, and names the inputs involved without
  repeating their values;
- never logs a request and never lets a response be cached.

`/api/model-info` forwards the model's version and holdout performance, cached for an hour.
The model's address is in `MODEL_API_URL`, which only the server can read.

## Consequences

- There is one place that enforces "only the 13 features", and it is tested against names,
  ids and whole FHIR resources.
- The model can move to another host by changing one server setting.
- The route is public. All it does is forward 13 numbers to an API that is already public and
  throttled, which is acceptable for a demonstration. A real deployment would require a
  signed-in session and its own rate limit.
- After a quiet spell the Lambda needs time to start. During the build one first call took more
  than 20 seconds, against 0.2 seconds once warm. The clinician then sees "The model took too
  long to answer. Try again.", and the second attempt normally works.
- Thirteen values can still describe a person in rare cases, such as a very old patient. With
  real patients they would be health data and need the same protection.
