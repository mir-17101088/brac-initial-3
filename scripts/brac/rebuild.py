"""What other parts of the app prepare from BRAC's data, made again when that data changes."""

from __future__ import annotations

import subprocess
from pathlib import Path

from .common import CENTRES, CLUES, FACTS, QUIZ, App, Report

COUNTS = "the number of centres"
PRETTIER = "node_modules/prettier/bin/prettier.cjs"
UPAZILAS = "data-pipeline/upazilas/build.ts"
BORDERS = "data-pipeline/sources/upazila.json"
"""The borders of all upazilas, 11 MB, not in the repo (data-pipeline/sources/README.md)."""
# Changed file, script, what it makes, and the file that Prettier has to put in shape afterwards.
STEPS = (
    ({CLUES, COUNTS}, "data-pipeline/game/build-clues.ts", "clue bank", ""),
    ({FACTS, QUIZ}, "data-pipeline/game/build-facts.ts", "quiz", "src/features/play/facts.json"),
    ({CENTRES}, UPAZILAS, "upazila of every centre", ""),
    ({CLUES, COUNTS}, "data-pipeline/district-pages/build.ts", "facts on the pages of districts", ""),
)


def rebuild(app: App, report: Report, changed: set[str]) -> list[str]:
    done = []
    for sources, script, what, shape in STEPS:
        if app.dry or not sources & changed or not (app.root / script).exists():
            continue
        if script == UPAZILAS and not (app.root / BORDERS).exists():
            report.wrong(what, f"still the old one. Put the file with the borders at {BORDERS}, then: node {script}")
            continue
        steps = [["node", script], *([["node", PRETTIER, "--write", shape]] if shape else [])]
        for step in steps:
            ran = subprocess.run(step, cwd=app.root, capture_output=True, text=True, encoding="utf-8")
            if ran.returncode:
                why = next((x.strip() for x in ran.stderr.splitlines() if "Error:" in x), "it gave no reason")
                report.wrong(f"node {step[1]}", f"stopped, so the {what} is still the old one. {why}")
                break
        else:
            done.append(f"{what} made again ({Path(script).parent.name}/{Path(script).name})")
    return done
