"""Workbook rows to the app's files and back: the guide of each district, the big pictures, the facts
about BRAC, the quiz questions and the clues.

A section that has rows replaces that list in the app; a section without rows stays as it was, so BRAC
can send its files one after the other. An empty cell leaves what the app knows about the same thing
(matched by name); a dash clears it."""

from __future__ import annotations

import hashlib
import re
from datetime import datetime
from typing import Any

from .book import Book, Row, as_text
from .common import ATLAS, CLUES, DHAKA, FACTS, GUIDE, PAGE_PHOTOS, QUIZ, App, Places, Report, now, plain
from .photos import Photos
from .sheets import ABOUT, GUIDE_SHEETS, HINTS, IDENTITY, Sheet

# The same for every district, so nobody has to type them.
NATIONAL = [
    {"label": "জাতীয় জরুরি সেবা", "type": "police", "phone": "999"},
    {"label": "ফায়ার সার্ভিস হটলাইন", "type": "fire", "phone": "102"},
]
UNCHECKED = "সদর হাসপাতাল, থানা ও ফায়ার স্টেশনের নম্বর যাচাই হয়নি। তথ্য আসছে।"
PLACES = "intake/photo-places.json"
TOP = "home-top"
HOME_PHOTO = "src/lib/home-photo.ts"
IN_APP = "আগে যাচাই করা"


def empty(district_id: str) -> dict:
    return {
        "district_id": district_id, "updated_at": "", "draft": True, "line": "", "intro": "",
        "portal_url": None, "rivers": [], "glance": None, "glance_note": None,
        "programmes": [], "programmes_note": None, "reports": [], "award": None, "risk": None,
        "institutions": [], "initiatives": None, "ngo_note": None, "ngos": [], "routes": [],
        "stay": [], "contacts": list(NATIONAL), "contacts_note": UNCHECKED, "places": [], "foods": [],
    }  # fmt: skip


class Guides:
    def __init__(self, app: App, places: Places, photos: Photos, report: Report) -> None:
        self.app, self.places, self.photos, self.report = app, places, photos, report
        self.changes: dict[str, list[str]] = {}
        """By district: what is different now. For the summary."""

    def take(self, book: Book) -> None:
        atlas = self.app.read(ATLAS)
        before = self.app.text(ATLAS)
        for d in atlas["districts"]:
            self._district(d, book)
        self._places_on_pages(atlas)
        if self.app.write(ATLAS, atlas, "one line") and before:
            atlas["updated_at"] = now()
            self.app.write(ATLAS, atlas, "one line")

    def _district(self, d: dict, book: Book) -> None:
        name = GUIDE.format(d["id"])
        old = self.app.read(name)
        guide = {**(old or empty(d["id"]))}
        about = book.of(IDENTITY.key, d["id"])
        for row in about:
            row.values["photo"] = d["picture"] = self._photo(d, row, d["picture"], hero=True)
            guide.update({k: v for k, v in row.values.items() if k in guide and k not in row.open})
        touched = [s.key for s in GUIDE_SHEETS if self._section(s, d, guide, book)]
        if not about and not touched:
            return
        if not (guide["line"] and guide["intro"]):
            if touched or any(r.values.get("line") or r.values.get("intro") for r in about):
                self.report.wrong(
                    d["name"],
                    f'no page yet: the sheet "{IDENTITY.title}" needs a line and an introduction first'
                    + (f". Waiting: {', '.join(touched)}" if touched else ""),
                )
            return
        if old and {**old, "updated_at": ""} == {**guide, "updated_at": ""}:
            return
        self.changes[d["name_en"]] = [k for k, v in guide.items() if v != (old or empty(d["id"]))[k]]
        guide["updated_at"] = now()
        d["has_guide"] = True
        self.app.write(name, guide, "guide")

    def _section(self, sheet: Sheet, d: dict, guide: dict, book: Book) -> bool:
        rows = book.of(sheet.key, d["id"])
        note = {c.key: book.note(d["id"], c.key) for c in sheet.once_cols}
        if not rows and not any(note.values()):
            return False
        was = guide["risk"] or {"text": "", "hazards": []}
        known = was["hazards"] if sheet.key == "risk" else guide[sheet.key]
        items = [self._item(sheet, r, known if isinstance(known, list) else [], d) for r in rows]
        match sheet.key:
            case "risk":
                guide["risk"] = {"text": note["risk_text"] or was["text"], "hazards": items or was["hazards"]}
                if not guide["risk"]["text"]:
                    self.report.see(f"{sheet.title}, {d['name']}", "no general sentences about the risks")
                return True
            case "award":
                if len(items) > 1:
                    self.report.see(f"{sheet.title}, {d['name']}", "the page shows one winner, the latest")
                guide["award"] = max(items, key=lambda x: x["year"])
                return True
            case "contacts":
                sure = [x for x, r in zip(items, rows) if r.values.get("checked")]
                if len(sure) < len(items):
                    self.report.see(
                        f"{sheet.title}, {d['name']}",
                        f"{len(items) - len(sure)} of {len(items)} numbers have no date of checking and are not shown",
                    )
                guide["contacts"] = [*NATIONAL, *sure]
                guide["contacts_note"] = note["contacts_note"] or (None if sure else UNCHECKED)
                return True
            case "ngos":
                items = [x["name"] for x in items]
            case "glance" if rows and not note["glance_note"]:
                self.report.see(f"{sheet.title}, {d['name']}", "nobody says how old these figures are")
        if rows:
            guide[sheet.key] = items
            guide.update(note)
        else:
            guide.update({k: v for k, v in note.items() if v})
        return True

    def _item(self, sheet: Sheet, row: Row, known: list, d: dict) -> dict:
        by = sheet.unique or sheet.match
        same = [x for x in known if isinstance(x, dict) and plain(str(x[by])) == plain(str(row.values[by]))]
        old = same[0] if len(same) == 1 else {}
        item = {}
        for col in sheet.row_cols:
            if col.kind == "photo":
                item[col.key] = self._photo(d, row, old.get(col.key))
            elif col.kind not in ("district", "mark"):
                item[col.key] = old.get(col.key, row.values[col.key]) if col.key in row.open else row.values[col.key]
        return item

    def _photo(self, d: dict, row: Row, old: dict | None, hero: bool = False) -> dict | None:
        new = self.photos.find(d["slug"], d["id"], row.photo, row.where, hero) if row.photo else None
        return new or (old if "photo" in row.open else None)

    def _places_on_pages(self, atlas: dict) -> None:
        lands = self.photos.named("landscapes", {l["id"] for l in atlas["landscapes"]})
        for l in atlas["landscapes"]:
            l["photo"] = lands.get(l["id"], l["photo"])
        places = self.app.read(PLACES, [])
        large = frozenset(p["id"] for p in places if p.get("large"))
        photos = self.photos.named("pages", {p["id"] for p in places}, large)
        self.app.write(PAGE_PHOTOS, {**self.app.read(PAGE_PHOTOS, {}), **photos})
        if TOP in photos:
            self._top_of_home(photos[TOP]["src"])

    def _top_of_home(self, src: str) -> None:
        """index.html draws this photo before the app starts, so the name stands in two files."""
        code = self.app.text(HOME_PHOTO) or ""
        old = re.search(r"HOME_PHOTO = '(/photos/[^']+)'", code)
        page = self.app.text("index.html") or ""
        if not old or old[1] not in page:
            self.report.wrong("photos/pages", f"{HOME_PHOTO} and index.html no longer name the same photo: put {src} into both by hand")
            return
        self.app.write_text(HOME_PHOTO, code.replace(old[1], src))
        self.app.write_text("index.html", page.replace(old[1], src))

    # ------------------------------------------------------------ the way back

    def rows(self, ids: list[str]) -> dict[str, list[dict]]:
        """What the app has for these districts, as cells of the workbook."""
        out: dict[str, list[dict]] = {IDENTITY.key: [], **{s.key: [] for s in GUIDE_SHEETS}}
        for i in ids:
            guide, d = self.app.read(GUIDE.format(i)), self.places.by_id[i]
            whole = {**guide, "photo": d["picture"], "risk_text": (guide["risk"] or {}).get("text")}
            out[IDENTITY.key].append(self._cells(IDENTITY, whole, d))
            for sheet in GUIDE_SHEETS:
                items = guide["risk"]["hazards"] if sheet.key == "risk" and guide["risk"] else guide[sheet.key]
                if sheet.key == "award":
                    items = [items] if items else []
                if sheet.key == "contacts":
                    items = [{**x, "checked": IN_APP} for x in items if x not in NATIONAL]
                if sheet.key == "ngos":
                    items = [{"name": x} for x in items]
                lines = [self._cells(sheet, x, d) for x in items or []]
                note = {c.key: whole[c.key] for c in sheet.once_cols if whole[c.key]}
                if note and not lines:
                    lines = [{"district_id": d["name"]}]
                if note:
                    lines[0] = {**lines[0], **note}
                out[sheet.key] += lines
        return out

    def _cells(self, sheet: Sheet, item: dict, d: dict) -> dict:
        cells = {c.key: as_text(c, item.get(c.key), self.places, d["id"]) for c in sheet.row_cols if c.kind != "district"}
        return {"district_id": d["name"], **cells}


class Contents:
    """The files in content/: facts about BRAC, quiz questions, clues."""

    def __init__(self, app: App, places: Places, report: Report) -> None:
        self.app, self.places, self.report = app, places, report

    def take(self, book: Book) -> None:
        self._facts(book.rows.get("facts", []))
        self._quiz(book.rows.get("quiz", []))
        self._clues(book.rows.get("clues", []))

    def _facts(self, rows: list[Row]) -> None:
        facts = self.app.read(FACTS)
        at = {f["id"]: i for i, f in enumerate(facts)}
        today = datetime.now(DHAKA).date().isoformat()
        for row in rows:
            said = row.values.pop("id")
            given = {k: v for k, v in row.values.items() if k not in row.open}
            if said and said not in at:
                self.report.wrong(row.where, f'no fact with the key "{said}". Leave the key empty for a new fact')
                continue
            key = said or "new-" + _short(row.values["title_bn"])
            if key in at:
                old = facts[at[key]]
                if any(old[k] != v for k, v in given.items()):
                    facts[at[key]] = {**old, **given, "accessed": today}
            else:
                at[key] = len(facts)
                order = ("topic", "bn", "title_bn", "value_bn", "as_of", "source_title", "source_url")
                facts.append(
                    {"id": key, **{k: row.values[k] for k in order}, "accessed": today}
                    | {"confidence": row.values["confidence"], "use": ["about"], "note": None}
                )
                self.report.see(row.where, "a new fact: it shows on the pages about BRAC, not on home or in the quiz")
        if rows:
            self.app.write(FACTS, facts)

    def _quiz(self, rows: list[Row]) -> None:
        out = []
        for row in rows:
            v = row.values
            wrong = [v["wrong1"], v["wrong2"], v["wrong3"]]
            if len({plain(x) for x in (v["answer"], *wrong)}) < 4:
                self.report.wrong(row.where, "two of the four answers are the same, so the question is left out")
                continue
            out.append(
                {"id": "own-" + _short(v["ask"]), "district_id": row.district_id, "ask": v["ask"], "answer": v["answer"]}
                | {"wrong": wrong, "text": v["text"], "source_title": v["source_title"], "source_url": v["source_url"]}
            )
        if rows:
            self.app.write(QUIZ, out)

    def _clues(self, rows: list[Row]) -> None:
        clues = self.app.read(CLUES)
        for d in self.places.districts:
            new = []
            for row in (r for r in rows if r.district_id == d["id"]):
                v = row.values
                if plain(d["name"]) in plain(v["bn"]):
                    self.report.wrong(row.where, "the clue names the district, which gives the answer away; it is left out")
                elif not 1 <= v["tier"] <= 4:
                    self.report.wrong(row.where, "how well known: a number from 1 to 4, please; the clue is left out")
                else:
                    order = ("bn", "kind", "tier", "source_title", "source_url", "confidence", "shared_with")
                    new.append({"district_id": d["id"], "slug": d["slug"], **{k: v[k] for k in order}})
            if new:
                first = next((i for i, c in enumerate(clues) if c["district_id"] >= d["id"]), len(clues))
                clues = [c for c in clues if c["district_id"] != d["id"]]
                clues[first:first] = new
        if rows:
            self.app.write(CLUES, clues)

    def rows(self, ids: list[str]) -> dict[str, list[dict]]:
        cells = lambda sheet, x: {c.key: as_text(c, x[c.key], self.places, None) for c in sheet.cols if c.kind != "district"}
        clues = [c for c in self.app.read(CLUES) if c["district_id"] in ids]
        quiz = self.app.read(QUIZ, [])
        name = lambda i: self.places.by_id[i]["name"] if i else ""
        return {
            "facts": [cells(ABOUT, f) for f in self.app.read(FACTS)],
            "clues": [{"district_id": name(c["district_id"]), **cells(HINTS, c)} for c in clues],
            "quiz": [
                {**q, "district_id": name(q["district_id"]), **{f"wrong{n}": w for n, w in enumerate(q["wrong"], 1)}}
                for q in quiz
            ],
        }


def _short(text: Any) -> str:
    return hashlib.sha256(plain(str(text)).encode()).hexdigest()[:8]
