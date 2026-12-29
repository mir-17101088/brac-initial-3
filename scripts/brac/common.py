"""What every part of the intake shares: the app's files, the list of problems, digits and names."""

from __future__ import annotations

import difflib
import json
import re
import unicodedata
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable

ATLAS = "mocks/fixtures/atlas/atlas.json"
AREAS = "mocks/fixtures/admin-areas.json"
CENTRES = "mocks/fixtures/atlas/service-points.json"
GUIDE = "mocks/fixtures/atlas/guides/{}.json"
CLUE_BANK = "mocks/fixtures/atlas/clue-bank.json"
FACTS = "content/brac-facts.json"
CLUES = "content/district-facts.json"
QUIZ = "content/quiz-questions.json"
PAGE_PHOTOS = "content/page-photos.json"

DHAKA = timezone(timedelta(hours=6))
BN_DIGITS = "০১২৩৪৫৬৭৮৯"
_TO_BN = str.maketrans("0123456789", BN_DIGITS)
_TO_LATIN = str.maketrans(BN_DIGITS, "0123456789")


def bn(text: object) -> str:
    return str(text).translate(_TO_BN)


def latin(text: object) -> str:
    return str(text).translate(_TO_LATIN)


def plain(text: str) -> str:
    """For comparing names only. Bangla has two ways to store one letter; spaces and marks vary."""
    text = unicodedata.normalize("NFC", text).lower()
    return re.sub(r"[\s\-–—_.,'’‘()*/\u200b-\u200d\ufeff]", "", text)


def either(pattern: str) -> str:
    """A pattern that finds য়, ড় and ঢ় in both ways they are stored."""
    pattern = unicodedata.normalize("NFC", pattern)
    for base, one in (("\u09af", "\u09df"), ("\u09a1", "\u09dc"), ("\u09a2", "\u09dd")):
        pattern = pattern.replace(base + "\u09bc", f"(?:{base}\u09bc|{one})")
    return pattern


def now() -> str:
    return datetime.now(DHAKA).replace(microsecond=0).isoformat()


@dataclass
class Report:
    """Problems in plain words, each with its place in the workbook."""

    fix: list[str] = field(default_factory=list)
    """Wrong: that cell or row was left out."""
    look: list[str] = field(default_factory=list)
    """Taken in as it is, but somebody should look."""

    def wrong(self, where: str, text: str) -> None:
        self.fix.append(f"{where}: {text}")

    def see(self, where: str, text: str) -> None:
        self.look.append(f"{where}: {text}")


def _json(value: Any, style: str) -> str:
    """The three styles the app's files have, so that an unchanged file stays the same byte by byte."""
    if style == "one line":
        return json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n"
    if style == "guide":
        return json.dumps(value, ensure_ascii=False, indent=1) + "\n"
    text = json.dumps(value, ensure_ascii=False, indent=2)
    # Prettier keeps a short list on one line.
    short = lambda m: "[" + ", ".join(x.strip() for x in m[1].strip().split(",\n")) + "]"
    return re.sub(r'\[\n((?:\s+(?:"[^"\n]*"|\d+),?\n)+)\s+\]', short, text) + "\n"


class App:
    """The files the app reads. In a check nothing is written, only noted."""

    def __init__(self, root: Path, dry: bool = False) -> None:
        self.root = root
        self.dry = dry
        self.changed: list[str] = []
        self._new: dict[str, str] = {}

    def has(self, name: str) -> bool:
        return name in self._new or (self.root / name).exists()

    def text(self, name: str) -> str | None:
        if name in self._new:
            return self._new[name]
        path = self.root / name
        return path.read_text("utf-8") if path.exists() else None

    def read(self, name: str, missing: Any = None) -> Any:
        text = self.text(name)
        return missing if text is None else json.loads(text)

    def write_text(self, name: str, text: str) -> bool:
        if text == self.text(name):
            return False
        self._new[name] = text
        if name not in self.changed:
            self.changed.append(name)
        if not self.dry:
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, "utf-8", newline="\n")
        return True

    def write(self, name: str, value: Any, style: str = "prettier") -> bool:
        return self.write_text(name, _json(value, style))


# Spellings that BRAC's lists and older maps use, by the app's own English name.
OLD_NAMES = {
    "barisal": "barishal", "bogra": "bogura", "chittagong": "chattogram", "comilla": "cumilla",
    "jessore": "jashore", "brahamanbaria": "brahmanbaria", "maulvibazar": "moulvibazar",
    "netrokona": "netrakona", "nawabganj": "chapainababganj", "chapainawabganj": "chapainababganj",
    "jhalakathi": "jhalokati", "jhalokathi": "jhalokati", "jhalakati": "jhalokati",
    "khagrachari": "khagrachhari", "laxmipur": "lakshmipur", "রাঙামাটি": "rangamati",
    "রাঙ্গামাটি": "rangamati", "নেত্রকোণা": "netrakona", "মুন্সীগঞ্জ": "munshiganj",
    "লক্ষীপুর": "lakshmipur", "ব্রাহ্মণবাড়ীয়া": "brahmanbaria", "জয়পুরহাট": "joypurhat",
}  # fmt: skip


class Places:
    """Districts and upazilas by any name people write."""

    def __init__(self, app: App) -> None:
        self.districts: list[dict] = app.read(ATLAS)["districts"]
        self.by_id = {d["id"]: d for d in self.districts}
        self._district: dict[str, str] = {}
        for d in self.districts:
            for name in (d["name"], d["name_en"], d["slug"]):
                self._district[plain(name)] = d["id"]
        for old, new in OLD_NAMES.items():
            if plain(new) in self._district:
                self._district.setdefault(plain(old), self._district[plain(new)])
        self.upazilas: dict[str, list[dict]] = {}
        for u in app.read(AREAS)["upazilas"]:
            self.upazilas.setdefault(u["district_id"], []).append(u)

    def district(self, name: str) -> str | None:
        key = plain(name)
        return self._district.get(key) or self._district.get(re.sub("(জেলা|district)$", "", key))

    def upazila(self, district_id: str, name: str) -> str | None:
        """Its id. "সদর" alone, or the name without "সদর" or "উপজেলা", counts too."""
        ends = "(উপজেলা|upazila|থানা|thana)$"
        key = re.sub(ends, "", plain(name))
        mine = self.upazilas.get(district_id, [])
        for same in (lambda a: a == key, lambda a: re.sub("(সদর|sadar)$", "", a) == key):
            hits = [u["id"] for u in mine if any(same(plain(n)) for n in u["name"].values() if n)]
            if hits:
                return hits[0]
        if key in ("সদর", "sadar"):
            hits = [u["id"] for u in mine if re.search("sadar$", plain(u["name"]["en"]))]
            return hits[0] if len(hits) == 1 else None
        return None

    def upazila_name(self, district_id: str, upazila_id: str) -> str:
        u = next(u for u in self.upazilas[district_id] if u["id"] == upazila_id)
        return u["name"]["bn"] or u["name"]["en"]

    def nearest_district(self, name: str) -> str:
        return nearest(name, (n for d in self.districts for n in (d["name"], d["name_en"])))

    def nearest_upazila(self, district_id: str, name: str) -> str:
        names = [self.upazila_name(district_id, u["id"]) for u in self.upazilas.get(district_id, [])]
        return nearest(name, names) or f" Its upazilas: {', '.join(names)}."


def nearest(name: str, names: Iterable[str]) -> str:
    keys = {plain(n): n for n in names}
    hit = difflib.get_close_matches(plain(name), keys, n=1, cutoff=0.6)
    return f" Did you mean {keys[hit[0]]}?" if hit else ""
