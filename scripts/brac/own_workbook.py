"""BRAC's own workbook, one column per district and a whole section in one cell, turned into ours.

Only what the layout makes certain is taken apart. A sentence that says several things at once goes in
whole: its row turns yellow and stands on the sheet "দেখে নিন" for somebody to settle. Words are never
changed, except that "•" between two words becomes a comma. PINs are not copied."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Callable

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

from .book import UNFINISHED, shown
from .common import Places, either, latin, plain

# By the number BRAC gives the section. 4 (map), 13 (my visits), 14 (stories) and 15 (corrections)
# describe the app itself and hold nothing to show.
SECTIONS = {1: "identity", 2: "intro", 3: "glance", 5: "programmes", 6: "award", 7: "risk", 8: "institutions",
            9: "initiatives", 10: "ngos", 11: "visit", 12: "places"}  # fmt: skip
HEADINGS = {plain(x) for x in (
    "একনজরে ব্র্যাক", "ব্র্যাক কর্মসূচি, প্রকল্প ও প্রতিবেদন", "ব্র্যাক কর্মসূচি ও প্রকল্প", "বার্ষিক প্রতিবেদন",
    "স্যার ফজলে হাসান আবেদ মূল্যবোধ পুরস্কার বিজয়ী", "দুর্যোগ ও জলবায়ু ঝুঁকি", "গুরুত্বপূর্ণ প্রতিষ্ঠান",
    "উল্লেখযোগ্য সরকারি উদ্যোগ", "স্থানীয় এনজিও ও উন্নয়ন সহযোগী", "জেলায় যাওয়ার আগে জেনে নিন",
    "দর্শনীয় স্থান ও খাদ্য", "দর্শনীয় স্থান", "জেলা পরিচিতি", "পরিচিতি", "বিভাগীয় প্রতিবেদন",
)}  # fmt: skip
STAGE = re.compile(r"^\((?:ছবি|শর্ট স্টোরি|photo|short story)\)$|^[\s:.…•]*$", re.I)
LEVELS = (("অত্যধিক", "খুব বেশি"), ("উচ্চ", "বেশি"), ("মাঝারি", "মাঝারি"), ("নিম্ন", "কম"), ("কম", "কম"))
REPORTS = re.compile(either("(বার্ষিক|বিভাগীয়|জেলা ?ভিত্তিক) প্রতিবেদন"))
FOOD = re.compile(either("(স্থানীয় )?খাবার"))
SOLD = re.compile(either("^কোথায় পাওয়া যা(য়|বে)\\s*:?\\s*"))
PARTS = {k: re.compile(either(v)) for k, v in {"way": "যাতায়াত", "stay": "আবাসন|থাকার", "phone": "জরুরি"}.items()}
WAYS = {"রেলপথ": "রেল", "ট্রেন": "রেল", "সড়কপথ": "সড়ক", "বাস": "সড়ক", "নৌপথ": "নৌপথ", "নদীপথ": "নৌপথ"}
KINDS = (("হাসপাতাল", "হাসপাতাল"), ("থানা", "থানা"), ("পুলিশ", "থানা"), ("ফায়ার", "ফায়ার সার্ভিস"))

WHY = {
    "stops": ("পথের নামগুলো আলাদা করে 'কোন পথে' ও 'বাস, ট্রেন বা লঞ্চ' ঘরে লিখুন", "one sentence: put the stops and the names of trains or buses into their own cells"),
    "stay": ("এক সারিতে একটি থাকার জায়গা লিখুন, আর তা সরকারি না বেসরকারি", "one sentence: one row for each place to stay, and whose it is"),
    "phone": ("ফোন করে দেখে 'কবে যাচাই হলো' ঘরে তারিখ লিখুন", "call the number, then fill in the date of checking"),
    "whole": ("লেখাটি ভাগ করা যায়নি, পুরোটা এক ঘরে আছে", "could not be taken apart, it stands whole in one cell"),
    "story": ("পুরস্কারের গল্প ও ছবির জায়গা অ্যাপে এখনো নেই, তাই আনা হয়নি", "the app has no place yet for the winner's story and photo; not copied"),
    "winner": ("বিজয়ীর নাম নেই", "no name of the winner"),
    "column": ("এই কলামে জেলার নাম পাওয়া যায়নি, তাই আনা হয়নি", "no district in the first line of section 1 of this column, so nothing of it was taken"),
}  # fmt: skip


class Column:
    """One district of BRAC's workbook on its way into rows."""

    def __init__(self, district: str, add: Callable[..., None], note: Callable[[str, str, str], None]) -> None:
        self.district, self._add, self._note = district, add, note
        self.identity: dict[str, str] = {}

    def add(self, sheet: str, why: str = "", **cells: str) -> None:
        cells = {k: v for k, v in cells.items() if v and not UNFINISHED.search(v)}
        self._add(sheet, {"district_id": self.district, **cells}, bool(why))
        if why:
            self._note(sheet, self.district, why)

    # Each section by its layout.

    def take_identity(self, parts: list[list[str]]) -> None:
        lines = [x for p in parts for x in p]
        self.identity["line"] = " ".join(lines[1:] if len(lines) > 1 else lines)

    def take_intro(self, parts: list[list[str]]) -> None:
        self.identity["intro"] = " ".join(x for p in parts for x in p)

    def take_glance(self, parts: list[list[str]]) -> None:
        lines = [x for p in parts for x in p]
        while lines:
            label = lines.pop(0)
            if ":" in label:
                label, value = (x.strip() for x in label.split(":", 1))
            elif lines and re.match(r"[\d~]", latin(lines[0])):
                value = lines.pop(0)
            else:
                self.add("glance", "whole", label=label)
                continue
            if value and not UNFINISHED.search(value):
                self.add("glance", label=label, value=value)

    def take_programmes(self, parts: list[list[str]]) -> None:
        reports = False
        for part in parts:
            reports = reports or bool(REPORTS.match(part[0]) or re.search(r"\(PDF\)$", part[0], re.I))
            if reports:
                for line in part:
                    if re.search(r"[১২][০-৯]{3}", line):
                        self.add("reports", title=re.sub(r"\s*\(PDF\)$", "", line, flags=re.I))
                continue
            text = [x for x in part[1:] if not UNFINISHED.search(x)]
            self.add("programmes", name=part[0], text=" ".join(text))

    def take_award(self, parts: list[list[str]]) -> None:
        lines = [x for p in parts for x in p]
        starts = [i for i, x in enumerate(lines) if re.search(r"পুরস্কার\s*[১২][০-৯]{3}$", x)]
        for i, end in zip(starts, [*starts[1:], len(lines)]):
            year, person = lines[i][-4:], lines[i + 1 : end]
            if not person:
                continue
            years = next((n for n, x in enumerate(person) if "কর্মরত" in x), None)
            if UNFINISHED.search(person[0]) or years is None:
                self._note("award", self.district, "winner")
                continue
            found = re.search(r"[০-৯\d]+", person[years])
            self.add("award", name=person[0], role=", ".join(person[1:years]), year=year, years_at_brac=found[0] if found else "")
            if len(person) > years + 1:
                self._note("award", self.district, "story")

    def take_risk(self, parts: list[list[str]]) -> None:
        hazards, *text = parts
        for n, line in enumerate(hazards):
            name, _, inside = line.partition("(")
            level = next((ours for word, ours in LEVELS if word in inside), "")
            note = inside.rstrip(")। ").partition("—")[2]
            words = " ".join(x for p in text for x in p) if n == 0 else ""
            self.add("risk", "" if level or not inside else "whole", name=name.strip(), level=level, note=note.strip(), risk_text=words)

    def take_institutions(self, parts: list[list[str]]) -> None:
        for name, *rest in parts:
            kind, text = (rest[0], " ".join(rest[1:])) if len(rest) > 1 else ("", " ".join(rest))
            self.add("institutions", name=name, kind=kind, text=text)

    def take_initiatives(self, parts: list[list[str]]) -> None:
        for name, *rest in parts:
            self.add("initiatives", "" if rest else "whole", name=name, text=" ".join(rest))

    def take_ngos(self, parts: list[list[str]]) -> None:
        lines = [x for p in parts for x in p]
        note = " ".join(x for x in lines if x.endswith("।"))
        names = [n.strip() for x in lines if not x.endswith("।") for n in x.split(",") if n.strip()]
        for i, name in enumerate(names or [""]):
            self.add("ngos", name=name, ngo_note=note if i == 0 else "")

    def take_visit(self, parts: list[list[str]]) -> None:
        about = ""
        for line in (x for p in parts for x in p):
            head = next((k for k, words in PARTS.items() if words.match(line)), "")
            label, _, rest = (x.strip() for x in line.partition(":"))
            way = next((ours for word, ours in WAYS.items() if plain(label) == plain(word)), "")
            if head and not rest:
                about = head
            elif way:
                self.add("routes", "stops", mode=way, note=rest)
            elif about == "stay":
                self.add("stay", "stay", name=line)
            elif about == "phone" and rest:
                kind = next((ours for word, ours in KINDS if plain(word) in plain(label)), "অন্যান্য")
                self.add("contacts", "phone", label=label, type=kind, phone=rest)
            else:
                self.add("routes", "whole", note=line)

    def take_places(self, parts: list[list[str]]) -> None:
        food = False
        for part in parts:
            if FOOD.match(part[0]) and not food:
                food, part = True, part[1:]
            if not part:
                continue
            name, *rest = part
            if food:
                found = [SOLD.sub("", x) for x in rest if SOLD.match(x)]
                text = [x for x in rest if not SOLD.match(x)]
                self.add("foods", "" if text else "whole", name=name, text=" ".join(text), where=" ".join(found))
                continue
            text = " ".join(rest)
            # "পদমদী, বালিয়াকান্দি (সমাধি ও জাদুঘর)।": where it is, and in brackets what it is.
            split = re.fullmatch(r"([^()।]{3,50}?)\s*\((.+)\)(।?)", text)
            where, text = (split[1], split[2] + split[3]) if split else ("", text)
            self.add("places", "" if text else "whole", name=name, where=where, text=text)


def convert(path: Path, places: Places) -> tuple[dict[str, list[dict]], set[tuple[str, int]], list[tuple[str, str, str]]]:
    """Rows by sheet, the yellow ones among them, and the notes as (sheet, district, reason)."""
    ws = load_workbook(path, data_only=True).worksheets[0]
    rows: dict[str, list[dict]] = {"identity": []}
    marked: set[tuple[str, int]] = set()
    notes: list[tuple[str, str, str]] = []

    def add(sheet: str, cells: dict, look: bool) -> None:
        mine = rows.setdefault(sheet, [])
        if look:
            marked.add((sheet, len(mine)))
        mine.append(cells)

    def note(*what: str) -> None:
        if what not in notes:
            notes.append(what)

    for n in range(3, ws.max_column + 1):
        cells = _sections(ws, n)
        first = [x for p in cells.get("identity", []) for x in p][:1]
        name = next((places.district(x) for x in [*first, shown(ws.cell(2, n))] if x and places.district(x)), None)
        if not name:
            if cells:
                note("identity", get_column_letter(n), "column")
            continue
        column = Column(places.by_id[name]["name"], add, note)
        for section, parts in cells.items():
            getattr(column, f"take_{section}")(parts)
        rows["identity"].append({"district_id": column.district, **column.identity})
    return rows, marked, notes


def _sections(ws: Any, n: int) -> dict[str, list[list[str]]]:
    """The cells of one column as paragraphs of lines, without headings and stage directions."""
    out: dict[str, list[list[str]]] = {}
    section = None
    for r in range(3, ws.max_row + 1):
        label = re.match(r"\s*(\d+)\.", str(ws.cell(r, 1).value or ""))
        if label:
            section = SECTIONS.get(int(label[1]))
        text = str(ws.cell(r, n).value or "")
        if not section or not text.strip():
            continue
        parts: list[list[str]] = [[]]
        for line in (x.strip() for x in re.split(r"\r?\n", text.replace("\u00a0", " "))):
            if not line:
                parts.append([])
            elif not STAGE.match(line) and plain(line) not in HEADINGS and not re.match("পিন", line):
                parts[-1].append(re.sub(r"\s*•\s*", ", ", line))
        out.setdefault(section, []).extend(p for p in parts if p)
    return {k: v for k, v in out.items() if v}


def say(notes: list[tuple[str, str, str]], titles: dict[str, str], language: int) -> list[str]:
    """The notes as lines: 0 = Bangla, for the workbook; 1 = English, for the screen."""
    return [f"{titles[sheet]}, {district}: {WHY[why][language]}" for sheet, district, why in notes]
