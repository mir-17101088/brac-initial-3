"""docs/PLACEHOLDERS.md: what the app still waits for, counted from the app's own files. Districts that
miss the same things share a row."""

from __future__ import annotations

import re
from typing import Callable, Iterable

from .common import AREAS, ATLAS, CENTRES, CLUES, FACTS, GUIDE, PAGE_PHOTOS, App, Places, latin
from .guides import NATIONAL, PLACES
from .sheets import ABOUT, GUIDE_SHEETS, HINTS, IDENTITY

OUT = "docs/PLACEHOLDERS.md"
TITLE = {s.key: s.title for s in (IDENTITY, *GUIDE_SHEETS, ABOUT, HINTS)}
Gap = tuple[str, str, Callable[[dict], int]]

# What is missing, the sheet it goes into, and how many of it a guide lacks.
GAPS: tuple[Gap, ...] = (
    ("BRAC's word that the page is right (it says \"draft\" until then)", "identity", lambda g: g["draft"]),
    ("figures at a glance", "glance", lambda g: not g["glance"]),
    ("list of programmes", "programmes", lambda g: not g["programmes"]),
    ("programmes counted in the figures but not in the list", "programmes", lambda g: uncounted(g)),
    ("what a programme does", "programmes", lambda g: none(g["programmes"], "text")),
    ("list of annual reports", "reports", lambda g: not g["reports"]),
    ("link to a report", "reports", lambda g: none(g["reports"], "url")),
    ("winner of the values award", "award", lambda g: not g["award"]),
    ("disaster risks", "risk", lambda g: not g["risk"]),
    ("how high a risk is", "risk", lambda g: none((g["risk"] or {}).get("hazards", []), "level")),
    ("key institutions", "institutions", lambda g: not g["institutions"]),
    ("words about an institution", "institutions", lambda g: none(g["institutions"], "text")),
    ("government initiatives", "initiatives", lambda g: not g["initiatives"]),
    ("other organisations", "ngos", lambda g: not g["ngos"]),
    ("how to get there", "routes", lambda g: not g["routes"]),
    ("where to stay", "stay", lambda g: not g["stay"]),
    ("checked numbers of hospital, police and fire station", "contacts", lambda g: len(g["contacts"]) <= len(NATIONAL)),
    ("places to see", "places", lambda g: not g["places"]),
    ("food and products", "foods", lambda g: not g["foods"]),
)


def none(items: Iterable[dict], key: str) -> int:
    return sum(not x[key] for x in items)


def uncounted(guide: dict) -> int:
    said = next((x["value"] for x in guide["glance"] or [] if "কর্মসূচি" in x["label"]), "")
    number = re.match(r"\d+", latin(said))
    return max(0, int(number[0]) - len(guide["programmes"])) if number else 0


def write_missing(app: App, places: Places) -> None:
    atlas = app.read(ATLAS)
    names = {d["id"]: d["name_en"] for d in atlas["districts"]}
    guides = {i: app.read(GUIDE.format(i)) for i in names if app.has(GUIDE.format(i))}
    book = lambda key: f"workbook, sheet {TITLE[key]}"

    def who(ids: Iterable[str]) -> str:
        ids = list(ids)
        rest = [names[i] for i in names if i not in ids]
        if len(ids) <= 6:
            return ", ".join(names[i] for i in ids)
        return f"{len(ids)} districts" + (f" (all but {', '.join(rest)})" if len(rest) <= 6 else "")

    rows: list[tuple[str, str, str]] = []
    without = [i for i in names if i not in guides]
    if without:
        rows.append(("**The whole page**: all sections of the workbook", who(without), "workbook, every sheet"))
    for what, sheet, count in GAPS:
        lack = {i: int(count(g)) for i, g in guides.items() if count(g)}
        if lack:
            many = sum(lack.values())
            each = f" ({', '.join(f'{names[i]} {n}' for i, n in lack.items())})" if many > len(lack) and len(lack) <= 6 else ""
            rows.append((what, who(lack) if not each else each[2:-1], book(sheet)))
    rows.append(("video of the district", "all", "no place in the workbook yet"))

    pictures = {d["id"]: d["picture"] for d in atlas["districts"]}
    borrowed = [i for i, p in pictures.items() if p and p["sample"]]
    photo = "`intake/photos/<district>/`, name in sheet "
    rows.append(("big picture at the top", who(i for i, p in pictures.items() if not p), photo + TITLE["identity"]))
    if borrowed:
        rows.append(("BRAC's own big picture instead of a borrowed one", who(borrowed), photo + TITLE["identity"]))
    for key, what in (("places", "place"), ("foods", "food or product"), ("institutions", "institution")):
        for state, test in (("no photo", lambda p: not p), ("a borrowed photo", lambda p: p and p["sample"])):
            n = {i: sum(bool(test(x["photo"])) for x in g[key]) for i, g in guides.items()}
            if any(n.values()):
                said = ", ".join(f"{names[i]} {c}" for i, c in n.items() if c)
                rows.append((f"{what} with {state}", said if len(n) <= 6 else f"{sum(n.values())} in {sum(map(bool, n.values()))} districts", photo + TITLE[key]))
    for l in atlas["landscapes"]:
        lack = [w for w, k in (("words", "text"), ("list of districts", "district_ids"), ("photo", "photo")) if not l[k]]
        if lack:
            where = f"photo: `intake/photos/landscapes/{l['id']}.jpg`" + ("; the rest: `landscapes` in `atlas.json`" if len(lack) > 1 else "")
            rows.append((f"landscape \"{l['id']}\": {', '.join(lack)}", "home", where))
    have = app.read(PAGE_PHOTOS, {})
    slots: dict[tuple[str, str], list[dict]] = {}
    for p in app.read(PLACES, []):
        if p["id"] not in have:
            slots.setdefault((p["shows"], p["min"]), []).append(p)
    for (shows, least), some in slots.items():
        pages = f"page `{some[0]['page']}`" if len(some) == 1 else f"{len(some)} pages under `{some[0]['page'].rsplit('/', 1)[0]}/`"
        name = some[0]["id"] if len(some) == 1 else "<id>"
        note = "" if len(some) == 1 else "; the ids: `intake/photo-places.json`"
        rows.append((f"photo: {shows} ({least} or larger)", pages, f"`intake/photos/pages/{name}.jpg`{note}"))

    centres = app.read(CENTRES)
    count = lambda test: f"{sum(map(test, centres)):,} of {len(centres):,} centres"
    new_list = "a new centre list (`docs/WIRE-UP.md`, 3)"
    rows += [
        ("exact position (now only roughly known, so no way there)", count(lambda c: c["position"] == "approximate"), new_list),
        ("any usable position", count(lambda c: c["position"] == "unknown"), new_list),
        ("address in the app", count(lambda c: not c["address"]), "`python scripts/centres.py --addresses`"),
        ("opening hours, photo, official phone number", "all centres", "not in the list or the contract yet"),
        ("Bangla name of the area", count(lambda c: not c["area"]), "`data-pipeline/atlas/area-names.mjs`"),
    ]
    areas = [u for u in app.read(AREAS)["upazilas"] if not u["name"]["bn"]]
    rows.append(("Bangla name of an upazila or city thana", f"{len(areas)} in {len({u['district_id'] for u in areas})} districts", f"`{AREAS}`, `name.bn`"))

    facts = app.read(FACTS)
    unsure = [f["title_bn"] for f in facts if f["confidence"] != "high"]
    if unsure:
        rows.append((f"BRAC's word on {len(unsure)} facts about itself: {', '.join(unsure)}", "home, `/brac`", book("facts") + ", last column"))
    rows.append(("the year of a figure or fact", f"{sum(not f['as_of'] for f in facts)} of {len(facts)} facts", book("facts")))
    clues = app.read(CLUES)
    few = [i for i in names if sum(c["district_id"] == i for c in clues) < 3]
    if few:
        rows.append(("at least three clues for the daily game", who(few), book("clues")))
    weak = [c["district_id"] for c in clues if c["confidence"] != "high"]
    if weak:
        rows.append((f"a second source for {len(weak)} clues", who(dict.fromkeys(weak)), book("clues")))

    lines = "\n".join(f"| {what} | {where} | {into} |" for what, where, into in rows)
    app.write_text(OUT, HEAD + lines + FOOT)


HEAD = """# What is still missing

Written by `python scripts/intake.py` from the app's own files; don't edit it by hand. After any change of data: `python scripts/intake.py --missing`. BRAC supplies everything below. "Workbook" is `intake/brac-content.xlsx`; how it goes in is in `docs/WIRE-UP.md`.

Until it comes, the app says "তথ্য আসছে" or leaves the part out. Nothing is made up. "Borrowed" photos are free ones from Wikimedia, credited on the page.

<!-- prettier-ignore -->
| Missing | Where | Goes into |
| --- | --- | --- |
"""
FOOT = """

Questions that BRAC has to decide (sign-in, figures that disagree on its own pages) are in `STATUS.md`.
"""
