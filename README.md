# T2D Risk SMART

A SMART on FHIR app for clinicians. It signs in to a FHIR server, finds a patient, and
estimates the risk of an emergency or inpatient visit in the 12 months after a new type 2
diabetes diagnosis, using the model from
[synthea-acute-care-risk](https://github.com/ohendarko/synthea-acute-care-risk).
**Synthetic-data demonstration. Not for clinical use.**

## Run it locally

Needs Node 22.12 or newer. Create `.env.local`:

```
MODEL_API_URL=<base URL of the model API>
NEXT_PUBLIC_FHIR_ISS=<R4 provider standalone URL from https://launch.smarthealthit.org>
```

Then run `npm install` and `npm run dev`, and open <http://localhost:3000>.
Checks: `npm run lint`, `npm run typecheck`, `npm test`.
