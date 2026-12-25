"""Compares data/reference.json (training SQL) with data/app.json (the app's own code).

Prints match rates and example mismatches, and writes them to docs/parity-report.md
(unless PARITY_DATA points at another population).

    python tools/parity/compare.py          compare only
    python tools/parity/compare.py --risk   also ask the model how much each mismatch
                                            changes the risk (needs MODEL_API_URL)
"""

import json
import os
import statistics
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = Path(os.environ.get("PARITY_DATA", Path(__file__).parent / "data"))
REPORT = ROOT / "docs" / "parity-report.md"
EXAMPLES = 5


def rate(matches: int, total: int) -> str:
    """Rounds down, so a single mismatch can never be shown as 100%."""
    if total == 0:
        return "n/a"
    return "100%" if matches == total else f"{int(1000 * matches / total) / 10}%"


def table(rows: list[tuple[str, int, int]], heading: str) -> list[str]:
    lines = [f"| {heading} | Patients compared | Exact matches | Match rate |",
             "| --- | ---: | ---: | ---: |"]
    lines += [f"| {name} | {total} | {ok} | {rate(ok, total)} |" for name, ok, total in rows]
    return lines


def predict(url: str, features: dict) -> float:
    """Sends 13 synthetic feature values, and nothing else, to the model."""
    request = urllib.request.Request(
        f"{url.rstrip('/')}/predict",
        data=json.dumps(features).encode(),
        headers={"content-type": "application/json"},
    )
    for wait in (1, 3, 9, None):
        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                return json.load(response)["risk"]
        except urllib.error.HTTPError as error:
            if error.code != 429 or wait is None:
                raise
        except TimeoutError:  # The model can take over 20 seconds to wake after a quiet spell.
            if wait is None:
                raise
        time.sleep(wait)
    raise RuntimeError("unreachable")


def risk_section(url: str, differing: list[str], reference: dict, app: dict,
                 compared: int) -> list[str]:
    changes = []
    for patient in differing:
        before = predict(url, reference[patient]["features"])
        after = predict(url, app[patient]["features"])
        changes.append((after - before) * 100)
    lines = ["", "## Effect of the remaining mismatches on the risk", ""]
    if not changes:
        return [*lines, "None: every patient's 13 inputs match."]
    sizes = sorted(abs(c) for c in changes)
    return [
        *lines,
        f"{len(changes)} of {compared} patients have at least one input that differs. For "
        "each, the live model scored both sets of inputs. Changes are in percentage points "
        "of risk (app minus training).",
        "",
        "| Measure | Percentage points |",
        "| --- | ---: |",
        f"| Median size of change | {statistics.median(sizes):.2f} |",
        f"| Largest change | {sizes[-1]:.2f} |",
        f"| Mean change, keeping the sign | {statistics.mean(changes):+.2f} |",
        f"| Patients whose risk moves by 1 point or more | {sum(s >= 1 for s in sizes)} |",
    ]


def main() -> None:
    reference_file = json.loads((DATA / "reference.json").read_text(encoding="utf-8"))
    reference = reference_file["patients"]
    app_file = json.loads((DATA / "app.json").read_text(encoding="utf-8"))
    app, errors = app_file["patients"], app_file["errors"]
    both = sorted(reference.keys() & app.keys())
    in_app = app.keys() | errors.keys()
    everyone = reference.keys() | in_app
    names = list(next(iter(reference.values()))["features"])

    def matches(patients: list[str], name: str) -> int:
        return sum(reference[p]["features"][name] == app[p]["features"][name] for p in patients)

    membership = [
        ("Cohort membership", len(reference.keys() & in_app), len(everyone)),
        ("Index date", sum(reference[p]["index_date"] == app[p]["index_date"] for p in both),
         len(both)),
    ]
    training = [p for p in both if reference[p]["has_365d_followup"]]
    lines = [
        "# Feature parity report", "",
        "Written by `tools/parity/compare.py`; do not edit by hand. The same synthetic people",
        "were exported by Synthea as CSV and as FHIR. The training SQL, ported to DuckDB, built",
        "the reference features from the CSV. The app's own code built them from the FHIR.",
        "ADR 0003 explains the method and every gap.", "",
        f"{reference_file['people']} people, {reference_file['t2d_patients']} with type 2 "
        f"diabetes, {len(reference)} meeting the training rules that apply at prediction time.",
        "", "## Cohort", "", *table(membership, "Check"),
        "", "## Features", "",
        *table([(f"`{n}`", matches(both, n), len(both)) for n in names], "Feature"),
        "", "## Features, exact training cohort only", "",
        "The same comparison, limited to patients who also have the year of follow-up that",
        "training required.", "",
        *table([(f"`{n}`", matches(training, n), len(training)) for n in names], "Feature"),
        "", "## Example mismatches", "",
        f"Up to {EXAMPLES} per check. Ids are Synthea's, for made-up people.", "",
    ]
    examples = [
        f"- Cohort membership, `{p}`: training {'in' if p in reference else 'out'}, "
        f"app {'in' if p in in_app else 'out'}"
        for p in sorted(reference.keys() ^ in_app)[:EXAMPLES]
    ]
    examples += [
        f"- Index date, `{p}`: training {reference[p]['index_date']}, app {app[p]['index_date']}"
        for p in both if reference[p]["index_date"] != app[p]["index_date"]
    ][:EXAMPLES]
    examples += [f"- Could not be scored, `{p}`: {e}" for p, e in sorted(errors.items())[:EXAMPLES]]
    for name in names:
        differing = [p for p in both
                     if reference[p]["features"][name] != app[p]["features"][name]]
        examples += [
            f"- `{name}`, `{p}`: training {reference[p]['features'][name]}, "
            f"app {app[p]['features'][name]}"
            for p in differing[:EXAMPLES]
        ]
    lines += examples or ["None."]

    if "--risk" in sys.argv:
        url = os.environ.get("MODEL_API_URL")
        if not url:
            sys.exit("--risk needs MODEL_API_URL in the environment")
        differing = [p for p in both if reference[p]["features"] != app[p]["features"]]
        lines += risk_section(url, differing, reference, app, len(both))

    # The report describes the main population. Other populations are only printed.
    if "PARITY_DATA" not in os.environ:
        REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
