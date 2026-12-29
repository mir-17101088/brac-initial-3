"""BRAC's list of centres into the app. What to do when a new list arrives: docs/WIRE-UP.md.

  python scripts/centres.py --check      read the lists in intake/centres, compare with the app, change nothing
  python scripts/centres.py              the same, and write the app's list, the counts and the report
  python scripts/centres.py --new        also take in the places that only the second list has
  python scripts/centres.py --addresses  give every centre its address, not only those in the two example districts

The first list is the one with "service_point_name" among its headings, the second the workbook with a
sheet for each kind (Aarong, AAF, BLC ...). BRAC's lists hold private numbers: they stay out of the repo.
The third input is the pins behind the map links of the second list (data-pipeline/sources/map-pins.csv,
written by scripts/map_links.py). They are used only while most of them agree with the first list.
--new and --addresses stay on once they are in the app. Needs Python 3.11 or newer with openpyxl."""

from __future__ import annotations

import argparse
import collections
import csv
import json
import re
import subprocess
import sys
from pathlib import Path

from openpyxl import load_workbook

from brac.book import MOBILE, private
from brac.borders import Borders, km
from brac.common import ATLAS, CENTRES, App, Places, Report, latin, now, plain
from brac.missing import write_missing
from brac.rebuild import COUNTS, rebuild

FOLDER = "intake/centres"
REPORT = "data-pipeline/reports/centres.md"
NEW = "data-pipeline/atlas/new-centres.json"
PINS = "data-pipeline/sources/map-pins.csv"
NEAR = 0.1
"""Kilometres up to which two positions are the same place."""
PIN_WINS: tuple[str, ...] = ()
"""Kinds, by BRAC's name for them, whose pin behind the link counts more than the main list. Empty until BRAC
says so; "Training & Learning Centre" is the one to ask about (data-pipeline/reports/centres.md)."""
WITH_ADDRESS = ("82", "93")
"""The app shows addresses in the two example districts only, until --addresses is used."""

# BRAC's kinds, by the group they have on the map. Anything else is "other".
GROUP = {
    "Microfinance Branch": "mf", "Customer Service Point": "csp", "BRAC Regional Office": "ro",
    "BRAC Divisional Office": "ro", "BRAC Bank Branch": "bank", "Training & Learning Centre": "blc",
    "Artisan Production Centre": "aaf", "Aarong Outlet": "aarong", "TB Diagnostic Centre": "health",
    "Urban Primary Health Centre (UPHC)": "health", "BRAC Healthcare Centre": "health",
    "Legal Aid Clinic": "legal", "Migration Support Centre": "mig", "BRAC Migrant Welfare Centre": "mig",
    "BCDM": "bcdm", "BRAC Academy School": "edu", "BRAC Kumon Centre": "edu", "BRAC University": "edu",
    "BRAC Driving School": "driving", "BRAC Nursery": "nursery",
}  # fmt: skip
KNOWN_OTHERS = {
    "BRAC Adaptation Clinic", "Fish Hatchery", "BRAC Career Hub", "BRAC Office", "Agriculture Centre", "Tea Estate",
    "Humanitarian Hub", "Seed Processing Centre", "AI Bull Centre", "Printing & Packaging Plant", "Processing Facility",
    "Craft Production Facility", "Silk Production Centre", "IT Services Office", "Internet Service Office",
}  # fmt: skip
NEW_KINDS = {"driving": "ড্রাইভিং স্কুল", "nursery": "নার্সারি"}
"""Groups that only the second list fills. They come into the app with their first place."""
# The sheets of the second list, by BRAC's own name for that kind in the first.
SHEETS = {
    "aarong": "Aarong Outlet", "aaf": "Artisan Production Centre", "blc": "Training & Learning Centre",
    "brachealthcare": "BRAC Healthcare Centre", "bracdrivingschool": "BRAC Driving School",
    "bracnursery": "BRAC Nursery", "bracacademy": "BRAC Academy School", "bcdm": "BCDM",
}  # fmt: skip
NEEDED = ("service_point_name", "service_point_type", "district", "latitude", "longitude", "coordinate_quality")
FAR_OUT = 2.0
"""Kilometres outside its district from which a pin is not drawn at all."""
ONE_A_DISTRICT = ("Training & Learning Centre", "Artisan Production Centre")
"""Kinds of which a district has hardly ever two: the same district is enough to pair them."""
NO_MEANING = {"brac", "learning", "learnig", "centre", "center", "ayesha", "abed", "foundation", "artisan", "main",
              "production", "district", "upazila", "bangladesh", "outlet", "aarong", "academy", "school"}  # fmt: skip


def words(*texts: object) -> set[str]:
    return set(re.findall("[a-z]{4,}", " ".join(str(t or "") for t in texts).lower())) - NO_MEANING


def read_lists(files: list[Path]) -> tuple[list[dict], list[dict], list[str]]:
    """Rows of the first list, rows of the second, and the names of the files."""
    first, second, main, other = [], [], [], []
    for path in files:
        book = load_workbook(path, data_only=True, read_only=True)
        for ws in book:
            rows = [r for r in ws.iter_rows(values_only=True) if any(c not in (None, "") for c in r)]
            heads = [[str(c or "").strip() for c in r] for r in rows[:5]]
            if rows and "service_point_name" in heads[0]:
                lack = [n for n in NEEDED if n not in heads[0]]
                if lack:
                    raise SystemExit(f"{path.name}: these columns are gone or renamed: {', '.join(lack)}")
                first += [dict(zip(heads[0], r)) for r in rows[1:]]
                main.append(path.name)
            elif plain(ws.title) in SHEETS:
                top = next((i for i, h in enumerate(heads) if "Latitude" in h and "District" in h), None)
                if top is None:
                    raise SystemExit(f'{path.name}, sheet {ws.title}: no line with the headings "District" and "Latitude"')
                second += [{**dict(zip(heads[top], r)), "kind": SHEETS[plain(ws.title)]} for r in rows[top + 1 :]]
                if path.name not in other:
                    other.append(path.name)
        book.close()
    return first, second, main + other


def read_pins(path: Path) -> dict[str, tuple[float, float]]:
    """By link: the pin it leads to. A bare point somebody has shared counts like a pin."""
    if not path.exists():
        return {}
    with path.open(encoding="utf-8", newline="") as f:
        return {r["link"]: (float(r["lat"]), float(r["lon"])) for r in csv.DictReader(f) if r["lat"]}


def number(value: object) -> float | None:
    try:
        return float(latin(value).strip())
    except ValueError:
        return None


def address(text: object) -> str | None:
    """Without any phone number: colleagues have typed their own into some of them."""
    said = re.sub(r"[\s,]*(?:Phone|Mobile|Mob|Cell|Contact|Tel)\b[\s.:-]*\+?\d[\d\s-]{5,}(?<=\d)", "", str(text or ""), flags=re.I)
    said = re.sub(r"[\s,]*(?:" + MOBILE.pattern + ")", "", said, flags=re.I).strip()
    return None if not said or private(said) else said


class Lists:
    def __init__(self, app: App, first: list[dict], second: list[dict], pins: dict[str, tuple[float, float]] | None = None) -> None:
        self.app, self.places, self.borders, self.pins = app, Places(app), Borders(app), pins or {}
        self.pins_used, self.pins_tried, self.pins_good = False, 0, 0
        self.notes: dict[str, list[list[str]]] = collections.defaultdict(list)
        self.centres = [c for c in map(self._centre, first) if c]
        self._second(second)
        for c in [*self.centres, *self.new]:
            self._place(c)
        self._names()

    def district(self, name: object, where: str) -> str | None:
        said = str(name or "").strip()
        found = self.places.district(said)
        if not found:
            guess = re.search(r"Did you mean (.+)\?", self.places.nearest_district(said))
            found = self.places.district(guess[1]) if guess else None
            self.notes["district names"].append([where, said or "empty", self.places.by_id[found]["name_en"] if found else "by its position"])
        return found

    def _centre(self, r: dict) -> dict | None:
        name, kind = (re.sub(r"\s+", " ", str(r[k] or "")).strip("\u200b ") for k in ("service_point_name", "service_point_type"))
        lat, lon = number(r["latitude"]), number(r["longitude"])
        if not name or lat is None or lon is None:
            self.notes["left out"].append([str(r.get("sl") or "?"), name or "no name", "no position at all"])
            return None
        quality = str(r["coordinate_quality"] or "").lower()
        if kind not in GROUP and kind not in KNOWN_OTHERS:
            self.notes["new kinds"].append([kind, name])
        return {
            "id": str(r.get("sl") or ""), "code": str(r.get("code") or "") or None, "name": name,
            "type": GROUP.get(kind, "other"), "kind": kind, "district_id": self.district(r["district"], name),
            "upazila": str(r.get("upazila_thana") or ""), "area": None, "address": address(r.get("address_details")),
            "lat": round(lat, 6), "lon": round(lon, 6), "x": 0, "y": 0,
            "position": "unknown" if quality.startswith("not") else "approximate" if quality.startswith("approx") else "exact",
        }  # fmt: skip

    # ------------------------------------------------------------ the second list

    def _second(self, rows: list[dict]) -> None:
        """Finds each place of the second list in the first. What isn't there is new.

        The first list's pins count. The second list's latitude and longitude seem to be the middle of
        a map window, not the pin (the reasons stand in the report). They serve only where the first
        list has no position, and never as exact. The pins behind the second list's links are exact,
        but only as long as most of those that can be compared agree with the first list."""
        found = []
        for r in rows:
            lat, lon = number(r["Latitude"]), number(r["Longitude"])
            name = re.sub(r"\s+", " ", str(r.get("Name") or r.get("Outlet Name") or r.get("Location") or ""))
            name = re.sub(r"\(\s+", "(", name).strip("\u200b ")
            if lat is None or lon is None:
                self.notes["left out"].append(["second list", name, "no position"])
                continue
            said = self.district(r["District"], name) or self.borders.district(lat, lon)
            link = next((str(v).strip() for k, v in r.items() if str(k).lower().startswith("google map") and v), "")
            found.append({**r, "name": name, "at": (lat, lon), "pin": self.pins.get(link), "district_id": said})
        pairs = []
        for i, f in enumerate(found):
            mine = words(f["name"], f.get("Location"))
            for c in (c for c in self.centres if c["kind"] == f["kind"]):
                away = km(f["at"], (c["lat"], c["lon"]))
                shared = len(mine & words(c["name"], c["upazila"]))
                same = f["district_id"] == c["district_id"]
                if (same and (shared or f["kind"] in ONE_A_DISTRICT)) or away < 0.5:
                    pairs.append((-same, -shared, away, i, c))
        taken: set[int] = set()
        used: set[str] = set()
        same_place = []
        for _, _, away, i, c in sorted(pairs, key=lambda p: p[:4]):
            if i in taken or c["id"] in used:
                continue
            taken.add(i)
            used.add(c["id"])
            same_place.append((away, i, c))
        self._try_pins([(c, found[i]["pin"]) for _, i, c in same_place if found[i]["pin"] and c["position"] == "exact"])
        for away, i, c in same_place:
            pin = found[i]["pin"] if self.pins_used else None
            if pin and (c["position"] != "exact" or c["kind"] in PIN_WINS):
                self.notes["pins taken"].append([c["kind"], c["name"], self._district(c), c["position"], "{:.5f}, {:.5f}".format(*pin)])
                c.update(lat=round(pin[0], 6), lon=round(pin[1], 6), position="exact")
                continue
            lost = c["position"] == "unknown"
            if away > 0.1:
                there = "{:.5f}, {:.5f}".format(*found[i]["at"])
                self.notes["two lists"].append([c["kind"], c["name"], self._pin(c), there, f"{away:.1f}", "second, as approximate" if lost else "first"])
            if lost:
                c.update(lat=round(found[i]["at"][0], 6), lon=round(found[i]["at"][1], 6), position="approximate")
        alone = [c for c in self.centres if c["kind"] in SHEETS.values() and c["id"] not in used]
        self.new = []
        for f in (f for i, f in enumerate(found) if i not in taken):
            twin = next((c for c in alone if c["kind"] == f["kind"]), None)
            if twin:  # one of a kind left over on each side: perhaps the same place
                alone.remove(twin)
                self.notes["one in each"].append([f["kind"], twin["name"], self._district(twin), f["name"], self._district(f)])
            else:
                c = self._new(f)
                there = self.borders.district(c["lat"], c["lon"])
                if c["position"] == "exact" and c["district_id"] not in (there, None):
                    in_it = self.places.by_id[there]["name_en"] if there else "no district"
                    self.notes["kept out"].append([c["name"], c["kind"], self._district(c), in_it, f"{c['lat']:.5f}, {c['lon']:.5f}"])
                else:
                    self.new.append(c)
        self.notes["only in the first"] = [[c["kind"], c["name"], self._district(c)] for c in alone]

    def _try_pins(self, both: list[tuple[dict, tuple[float, float]]]) -> None:
        """The proof of the pins: at places the first list knows exactly, do they lie on the same spot?"""
        rows = [(km(pin, (c["lat"], c["lon"])), c, pin) for c, pin in both]
        good = sum(away <= NEAR for away, _, _ in rows)
        self.pins_tried, self.pins_good = len(rows), good
        self.pins_used = good * 2 > len(rows)
        kinds = collections.Counter(c["kind"] for _, c, _ in rows)
        near = collections.Counter(c["kind"] for away, c, _ in rows if away <= NEAR)
        self.notes["pins by kind"] = [[k, n, near[k]] for k, n in kinds.most_common()]
        for away, c, pin in sorted(rows, key=lambda r: -r[0]):
            if away > NEAR:
                self.notes["pins apart"].append([c["kind"], c["name"], self._district(c), self._pin(c), "{:.5f}, {:.5f}".format(*pin), f"{away:.1f}"])

    def _pin(self, c: dict) -> str:
        return f"{c['lat']:.5f}, {c['lon']:.5f} ({c['position']})"

    def _district(self, c: dict) -> str:
        return self.places.by_id[c["district_id"]]["name_en"] if c["district_id"] else "?"

    def _new(self, f: dict) -> dict:
        name = f["name"] if re.search("brac|aarong", f["name"], re.I) else f"{f['kind']}, {f['name']}"
        pin = f["pin"] if self.pins_used else None
        lat, lon = pin or f["at"]
        return {
            "id": re.sub("[^a-z0-9]+", "-", re.sub("brac |centre|center", "", name.lower())).strip("-"), "code": None, "name": name,
            "type": GROUP.get(f["kind"], "other"), "kind": f["kind"], "district_id": f["district_id"],
            "upazila": str(f.get("Location") or "").strip(), "area": None, "address": address(f.get("Address") or f.get("Outlet Address")),
            "lat": round(lat, 6), "lon": round(lon, 6), "x": 0, "y": 0, "position": "exact" if pin else "approximate",
        }  # fmt: skip

    # ------------------------------------------------------------ every centre

    def _place(self, c: dict) -> None:
        """Its spot on the map, and how far the pin can be trusted."""
        c["x"], c["y"] = self.borders.on_map(c["lat"], c["lon"])
        pin = self.borders.district(c["lat"], c["lon"])
        if not c["district_id"]:
            c["district_id"] = pin
        if c["district_id"] in (pin, None) or c["position"] == "unknown":
            return  # on a beach the nearest outline counts, so nobody stands in the sea
        out = self.borders.areas[c["district_id"]].distance(c["lat"], c["lon"])
        was, c["position"] = c["position"], "unknown" if out > FAR_OUT else "approximate"
        there = self.places.by_id[pin]["name_en"] if pin else "no district"
        self.notes["outside"].append([c["id"], c["name"], c["kind"], self._district(c), there, f"{out:.1f}", was, c["position"]])

    def _names(self) -> None:
        """Bangla names of the areas, by the table the app's pages use."""
        code = (
            "import {readFileSync} from 'node:fs'; import {areaNames} from './data-pipeline/atlas/area-names.mjs';"
            "const name = areaNames(JSON.parse(readFileSync('mocks/fixtures/admin-areas.json', 'utf8')));"
            "console.log(JSON.stringify(JSON.parse(readFileSync(0, 'utf8')).map(([d, u]) => name(d, u))))"
        )
        both = [*self.centres, *self.new]
        ask = json.dumps([[c["district_id"], c["upazila"]] for c in both])
        ran = subprocess.run(["node", "--input-type=module", "-e", code], cwd=self.app.root, input=ask, capture_output=True, text=True, encoding="utf-8", check=True)
        for c, area in zip(both, json.loads(ran.stdout)):
            c["area"] = area


# ---------------------------------------------------------------- against the app's present list


class Settled:
    """The new list with the ids the app knows, so that links and saved visits go on working."""

    def __init__(self, lists: Lists, old: list[dict], extra: list[dict]) -> None:
        added = {c["id"] for c in extra}
        left = {c["id"]: c for c in old if c["id"] not in added}
        self.new: list[dict] = []
        self.changed: dict[str, list[list[str]]] = collections.defaultdict(list)
        pairs: dict[int, dict] = {}
        # The surest sign first: same number and name, same number and code, same name, same code.
        signs = (
            lambda c: (c["id"], c["type"], plain(c["name"])),
            lambda c: (c["id"], c["type"], c["code"]) if c["code"] else None,
            lambda c: (c["type"], plain(c["name"]), c["district_id"]),
            lambda c: (c["type"], c["code"]) if c["code"] else None,
        )
        for sign in signs:
            at = collections.defaultdict(list)
            for o in left.values():
                at[sign(o)].append(o)
            for i, c in enumerate(lists.centres):
                hit = at.get(sign(c), []) if i not in pairs and sign(c) else []
                if len(hit) == 1 and hit[0]["id"] in left:
                    pairs[i] = left.pop(hit[0]["id"])
        self.gone = list(left.values())
        numbers = [int(c["id"]) for c in (*old, *lists.centres) if c["id"].isdigit()]
        used = {o["id"] for o in old}
        for i, c in enumerate(lists.centres):
            if i in pairs:
                self._against(c, pairs[i], lists)
                continue
            if not c["id"] or c["id"] in used:
                c["id"] = str(max(numbers) + 1)
                numbers.append(int(c["id"]))
            used.add(c["id"])
            self.new.append(c)
        self.centres = lists.centres

    def _against(self, c: dict, old: dict, lists: Lists) -> None:
        c["id"] = old["id"]
        if c["position"] == "unknown" and old["position"] == "approximate":
            c.update({k: old[k] for k in ("lat", "lon", "x", "y", "position")})  # from an earlier second list
        away = km((c["lat"], c["lon"]), (old["lat"], old["lon"]))
        if away > 0.1:
            self.changed["moved"].append([c["id"], c["name"], c["kind"], lists._district(c), f"{away:.1f}"])
        for key, what in (("name", "renamed"), ("district_id", "in another district"), ("kind", "of another kind"), ("position", "trusted differently")):
            if c[key] != old[key]:
                self.changed[what].append([c["id"], c["name"], str(old[key]), str(c[key])])


def count(atlas: dict, centres: list[dict]) -> None:
    """The numbers on the map come from the list and from nowhere else."""
    kinds = collections.Counter(c["type"] for c in centres)
    by_district: dict[str, collections.Counter] = {d["id"]: collections.Counter() for d in atlas["districts"]}
    for c in centres:
        by_district[c["district_id"]][c["type"]] += 1
    atlas["service_point_total"] = len(centres)
    have = {t["id"] for t in atlas["point_types"]}
    last = len(atlas["point_types"]) - 1  # "other" stays at the end
    atlas["point_types"][last:last] = [{"id": i, "name": name, "count": 0} for i, name in NEW_KINDS.items() if kinds[i] and i not in have]
    for t in atlas["point_types"]:
        t["count"] = kinds[t["id"]]
    for d in atlas["districts"]:
        d["points_by_type"] = dict(by_district[d["id"]])
        d["point_total"] = sum(by_district[d["id"]].values())


# ---------------------------------------------------------------- the report


def table(heads: str, rows: list[list], most: int = 60) -> str:
    names = heads.split("|")
    cell = lambda x: str(x).replace("|", "/")
    lines = [f"| {' | '.join(names)} |", f"|{' --- |' * len(names)}", *(f"| {' | '.join(map(cell, r))} |" for r in rows[:most])]
    if len(rows) > most:
        lines.append(f"\n{len(rows) - most} more rows are not shown.")
    return "\n".join(lines) + "\n"


def write_report(app: App, lists: Lists, done: Settled, files: list[str], new_in: bool) -> None:
    n = lists.notes
    trust = collections.Counter(c["position"] for c in done.centres)
    parts = [
        "# BRAC's list of centres\n",
        f"Written by `python scripts/centres.py` from {' and '.join(f'`{f}`' for f in files)}; don't edit it by hand. "
        "Positions are latitude and longitude, distances are straight lines in kilometres.\n",
        table("What|Number", [
            ["Centres in the main list", f"{len(done.centres):,}"],
            ["New since the list the app had", len(done.new)], ["Gone", len(done.gone)],
            *([what.capitalize(), len(rows)] for what, rows in done.changed.items()),
            ["Position exact", f"{trust['exact']:,}"], ["Position approximate: drawn, but no way there", trust["approximate"]],
            ["Position unknown: listed, not drawn", trust["unknown"]], ["Pin outside the district it is listed in", len(n["outside"])],
            ["Only in the second list", f"{len(lists.new)}, {'taken in' if new_in else 'not in the app'}"],
            *([["Centres in the app", f"{len(done.centres) + len(lists.new):,}"]] if new_in else []),
        ]),
    ]  # fmt: skip

    def add(title: str, text: str, heads: str, rows: list[list]) -> None:
        if rows:
            parts.append(f"## {title}\n\n{text}\n\n{table(heads, rows)}")

    if lists.pins:
        parts.append(
            "## The pins behind BRAC's map links\n\n"
            f"The second list has a Google Maps link beside each place. {len(lists.pins)} of them lead to a pin (`{PINS}`, read once by `scripts/map_links.py`). "
            f"At {lists.pins_tried} places the main list has an exact position too: {lists.pins_good} pins lie within {NEAR * 1000:.0f} m of it. "
            + ("So the pins count as exact where the main list has none.\n" if lists.pins_used else "Too few agree, so the app uses none of them.\n")
        )
        parts.append(table(f"Kind|Compared|Within {NEAR * 1000:.0f} m", n["pins by kind"]))
    before = "Compared with the list the app had before this run."
    brief = lambda centres: [[c["id"], c["name"], c["kind"], lists._district(c)] for c in centres]
    add("Moved by more than 100 m", before, "Id|Name|Kind|District|km", sorted(done.changed["moved"], key=lambda r: -float(r[4])))
    add("New", before, "Id|Name|Kind|District", brief(done.new))
    add("Gone", f"{before} They are taken out; a saved visit to one loses its page.", "Id|Name|Kind|District", brief(done.gone))
    for what in ("renamed", "in another district", "of another kind", "trusted differently"):
        add(what.capitalize(), before, "Id|Name|Before|Now", done.changed[what])
    add("The pin lies outside the district", "The list says one district, the pin stands in another. The app keeps the listed district. "
        f"Up to {FAR_OUT:.0f} km outside, the light is drawn without a way there; farther out it isn't drawn. BRAC should say which of the two is right.",
        "Id|Name|Kind|Listed in|Pin in|km outside|Position in the list|Now", n["outside"])  # fmt: skip
    add("The two lists disagree", "The app shows the main list's pin. The second list serves only where the main list has no position at all, and then as "
        "approximate, because its latitude and longitude seem to be the middle of a Google Maps window instead of the pin. In the lists of December 2026, "
        "at 12 of the 18 learning centres and 9 of the 10 Aarong shops below, it lies 145 to 220 screen points straight north of the main list's pin, at one "
        "zoom step or another, which is up to 22 km. A pin set by mistake would miss in any direction. This is our conclusion; BRAC has not confirmed it. "
        "The pins behind the links are a better measure; they have a section of their own above.",
        "Kind|Name|Main list|Second list|km apart|The app shows", sorted(n["two lists"], key=lambda r: -float(r[4])))  # fmt: skip
    add("Exact now, by the pin behind the link", "The main list had no exact position for these.", "Kind|Name|District|Main list|Pin", n["pins taken"])
    add("The pin behind the link lies elsewhere", f"More than {NEAR * 1000:.0f} m from the main list's exact position. The app shows the main list's. BRAC should say which one is right.",
        "Kind|Name|District|Main list|Pin behind the link|km apart", n["pins apart"])  # fmt: skip
    add("Kept out: the pin lies outside the district", "New places whose pin stands in another district than the list says. BRAC should say which of the two is right.",
        "Name|Kind|Listed in|Pin in|Pin", n["kept out"])  # fmt: skip
    add("Perhaps the same place", "One of a kind is left over in each list. Not taken in until BRAC says whether they are one.",
        "Kind|Main list|District|Second list|District", n["one in each"])  # fmt: skip
    state = "In the app since `--new` was used." if new_in else (
        "Not in the app: `python scripts/centres.py --new` takes them in. The total and the counts change with it, "
        "and driving schools and nurseries get groups of their own."
    )
    add("Only in the second list", f"{state} Ready to use in `{NEW}`.", "Name|Kind|District|Position",
        [[c["name"], c["kind"], lists._district(c), c["position"]] for c in lists.new])  # fmt: skip
    add("Only in the main list", "Of the kinds the second list covers.", "Kind|Name|District", n["only in the first"])
    add("Kinds nobody has grouped yet", 'They stand under "other". If they belong elsewhere, add them to `GROUP` in `scripts/centres.py`.',
        "Kind|Example", [list(x) for x in {k: v for k, v in n["new kinds"]}.items()])  # fmt: skip
    add("District names that had to be guessed", "Spelled in a way the app doesn't know.", "Name|As written|Taken for", n["district names"])
    add("Left out", "These rows are not in the app.", "Row|Name|Why", n["left out"])
    app.write_text(REPORT, re.sub(r"\n{3,}", "\n\n", "\n".join(parts)))


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for flag in ("--check", "--new", "--addresses"):
        p.add_argument(flag, action="store_true")
    p.add_argument("files", nargs="*", type=Path, help=f"BRAC's lists; without any, every workbook in {FOLDER}")
    p.add_argument("--root", type=Path, default=Path(__file__).resolve().parent.parent, help="for the tests")
    args = p.parse_args(argv)

    app = App(args.root, dry=args.check)
    files = args.files or sorted(f for f in (args.root / FOLDER).glob("*.xlsx") if not f.name.startswith("~"))
    first, second, names = read_lists(files)
    if not first:
        print(f"No list of centres found. Put BRAC's workbook into {FOLDER}, or name it: python scripts/centres.py <file>")
        return 2
    old = app.read(CENTRES)
    lists = Lists(app, first, second, read_pins(args.root / PINS))
    extra = lists.new = lists.new or app.read(NEW, [])
    done = Settled(lists, old, extra)
    added = {c["id"] for c in extra}
    new_in = args.new or any(c["id"] in added for c in old)
    everywhere = any(c["address"] and c["district_id"] not in WITH_ADDRESS for c in old if c["id"] not in added)
    if not (args.addresses or everywhere):
        for c in done.centres:
            if c["district_id"] not in WITH_ADDRESS:
                c["address"] = None
    app.write(CENTRES, [*done.centres, *(extra if new_in else [])], "one line")
    app.write(NEW, extra)
    atlas = app.read(ATLAS)
    count(atlas, app.read(CENTRES))
    counts = app.write(ATLAS, atlas, "one line")
    if counts:
        app.write(ATLAS, {**atlas, "updated_at": now()}, "one line")
    if app.changed or not app.has(REPORT):  # a second run would only say that nothing has moved
        write_report(app, lists, done, names, new_in)
    report = Report()
    made = rebuild(app, report, {*app.changed, *([COUNTS] if counts else [])})
    write_missing(app, Places(app))

    trust = collections.Counter(c["position"] for c in done.centres)
    print(f"Read: {len(first):,} centres in the main list, {len(second)} in the second.")
    print(", ".join([f"New {len(done.new)}", f"gone {len(done.gone)}", *(f"{w} {len(r)}" for w, r in done.changed.items() if r)]))
    print(f"Positions: {trust['exact']:,} exact, {trust['approximate']} approximate, {trust['unknown']} unknown; {len(lists.notes['outside'])} outside their district.")
    if lists.pins:
        print(f"Pins behind the map links: {len(lists.pins)}; {lists.pins_good} of {lists.pins_tried} within {NEAR * 1000:.0f} m of the main list, {'used' if lists.pins_used else 'NOT used'}; exact now {len(lists.notes['pins taken'])}; kept out {len(lists.notes['kept out'])}.")
    print(f"Only in the second list: {len(extra)}, " + ("in the app." if new_in else "not in the app (--new takes them in)."))
    for title, lines in (("To fix", report.fix), ("Would change" if app.dry else "Written", [*app.changed, *made])):
        if lines:
            print(f"\n{title}:", *(f"  {x}" for x in lines), sep="\n")
    if not app.changed:
        print("\nNothing changes: the app already has this list.")
    print(f"\nEverything in detail: {REPORT}" + (" (written without --check)" if app.dry else ""))
    return 1 if report.fix else 0


if __name__ == "__main__":
    raise SystemExit(main())
