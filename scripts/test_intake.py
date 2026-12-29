"""The proof that the intake works: python scripts/test_intake.py

1. Rajbari and Tangail go into the workbook and come back as the same files, byte by byte, although the
   app they come back to has lost them.
2. A district that doesn't exist, in a folder of its own, goes the whole way: texts, photos, mistakes.
3. BRAC's own workbook, one column per district, becomes ours. With BRAC's real file as well when the
   variable BRAC_FILES names the folder it lies in.
4. The files in the repo hold no private numbers or addresses."""

from __future__ import annotations

import contextlib
import io
import json
import os
import shutil
import sys
import tempfile
import unicodedata
import unittest
from pathlib import Path

from openpyxl import Workbook, load_workbook
from PIL import Image

from brac.book import Reader, private, shown, write_book
from brac.common import (
    AREAS, ATLAS, CENTRES, CLUE_BANK, CLUES, FACTS, GUIDE, PAGE_PHOTOS, QUIZ, App, Places, Report,
)  # fmt: skip
from brac.guides import HOME_PHOTO, NATIONAL, PLACES, TOP, Contents, Guides
from brac.missing import OUT
from brac.own_workbook import convert
from brac.photos import Photos
from brac.sheets import SHEETS
from intake import BOOK, main

ROOT = Path(__file__).resolve().parent.parent
LIGHTS = "src/lib/photo-light.json"


def copy_app(to: Path) -> None:
    guides = [GUIDE.format(p.stem) for p in (ROOT / GUIDE).parent.glob("*.json")]
    for name in (ATLAS, AREAS, CENTRES, FACTS, CLUES, QUIZ, PAGE_PHOTOS, PLACES, LIGHTS, HOME_PHOTO, "index.html", *guides):
        (to / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ROOT / name, to / name)


def read(root: Path, name: str):
    return json.loads((root / name).read_text("utf-8"))


def write(root: Path, name: str, value) -> None:
    (root / name).write_text(json.dumps(value, ensure_ascii=False), "utf-8")


def run(root: Path, *args: str) -> tuple[int, str]:
    said = io.StringIO()
    said.reconfigure = lambda **_: None  # type: ignore[attr-defined]
    with contextlib.redirect_stdout(said):
        code = main([*args, "--root", str(root)])
    return code, said.getvalue()


class Folder(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        copy_app(self.root)


class ThereAndBack(Folder):
    def test_same_files_word_for_word(self) -> None:
        whole = App(ROOT, dry=True)
        ids = ["82", "93"]
        photos = Photos(whole, self.root, Places(whole), Report())
        rows = {**Guides(whole, Places(whole), photos, Report()).rows(ids), **Contents(whole, Places(whole), Report()).rows(ids)}

        # The app forgets everything the workbook is supposed to bring back.
        for i in ids:
            (self.root / GUIDE.format(i)).unlink()
        atlas = read(self.root, ATLAS)
        for d in atlas["districts"]:
            if d["id"] in ids:
                d.update(has_guide=False, picture=None)
        write(self.root, ATLAS, atlas)
        write(self.root, CLUES, [c for c in read(self.root, CLUES) if c["district_id"] not in ids])
        bare = {"topic": "", "bn": "", "title_bn": "", "value_bn": None, "as_of": None, "source_title": "", "source_url": "", "confidence": ""}
        write(self.root, FACTS, [{**f, **bare} for f in read(self.root, FACTS)])

        app, report = App(self.root), Report()
        places = Places(app)
        write_book(self.root / "book.xlsx", places, rows)
        book = Reader(places, report).read(self.root / "book.xlsx")
        back = Photos(app, self.root, places, report)
        back.known = photos.known  # the borrowed photos lie in the app already
        Guides(app, places, back, report).take(book)
        Contents(app, places, report).take(book)

        self.assertEqual(report.fix, [])
        for i in ids:
            old, new = (r / GUIDE.format(i) for r in (ROOT, self.root))
            day = lambda text: json.loads(text)["updated_at"]
            same = new.read_text("utf-8").replace(day(new.read_text("utf-8")), day(old.read_text("utf-8")))
            self.assertEqual(same, old.read_text("utf-8"), f"guide {i}")
        self.assertEqual((self.root / CLUES).read_text("utf-8"), (ROOT / CLUES).read_text("utf-8"))
        self.assertEqual(read(self.root, ATLAS)["districts"], read(ROOT, ATLAS)["districts"])
        today = {f["id"]: f["accessed"] for f in read(self.root, FACTS)}
        self.assertEqual([{**f, "accessed": today[f["id"]]} for f in read(ROOT, FACTS)], read(self.root, FACTS))

    def test_template_in_the_repo_changes_nothing(self) -> None:
        shutil.copytree(ROOT / "intake", self.root / "intake", dirs_exist_ok=True, ignore=shutil.ignore_patterns("*.before.xlsx", "photos"))
        _, said = run(self.root, "--check")
        self.assertEqual(said.split("Would change: ")[1].split(), ["1", OUT], "run python scripts/intake.py, or --template")


TEST = "পরীক্ষাপুর"
ROWS = {
    "identity": [
        {"district_id": TEST, "line": "পরীক্ষার জন্য বানানো এক জেলা", "intro": "এই জেলা আসলে নেই।", "rivers": "এক নদী, দুই নদী",
         "portal_url": "www.example.org", "photo": "Big River.JPG", "draft": "হ্যাঁ"},
        {"district_id": "পরিক্ষাপুর", "line": "বানান ভুল"},
    ],
    "glance": [
        {"district_id": TEST, "label": "নারী", "value": "৮২%", "glance_note": "পরীক্ষার তথ্য"},
        {"district_id": TEST, "label": "কর্মী", "value": "xxx"},
    ],
    "programmes": [
        {"district_id": TEST, "name": "প্রথম কাজ", "text": "যোগাযোগ: ০১৭১২-৩৪৫৬৭৮"},
        {"district_id": TEST, "name": "দ্বিতীয় কাজ", "text": "ক" * 300},
        {"district_id": TEST, "name": "প্রথম  কাজ"},
        {"district_id": TEST, "name": "Avgv‡`i KvR Pj‡Q"},
    ],
    "reports": [
        {"district_id": TEST, "title": "Annual report of a test", "url": "https://example.org/a.pdf"},
        {"district_id": TEST, "title": "প্রতিবেদন দুই", "url": "report 2026.pdf"},
    ],
    "award": [
        {"district_id": TEST, "name": "আগের জন", "role": "পদ", "year": "২০২৫", "years_at_brac": "১০"},
        {"district_id": TEST, "name": "এবারের জন", "role": "পদ", "year": "২০২৬", "years_at_brac": "১২ বছর"},
    ],
    "risk": [
        {"district_id": TEST, "name": "বন্যা", "level": "অত্যধিক", "upazila_ids": "সদর, উত্তরপাড়া উপজেলা, উত্তরপাড়ো", "risk_text": "বর্ষায় পানি ওঠে।"},
    ],
    "institutions": [{"district_id": TEST, "name": "একটি কলেজ", "kind": "কলেজ", "photo": "college.jpg"}],
    "ngos": [{"district_id": TEST, "name": "এক সংস্থা", "ngo_note": "মোট ২টি"}, {"district_id": TEST, "name": "দুই সংস্থা"}],
    "routes": [{"district_id": TEST, "mode": "ট্রেন", "stops": "ঢাকা, পরীক্ষাপুর", "operators": "এক এক্সপ্রেস"}],
    "stay": [{"district_id": TEST, "name": "সার্কিট হাউস", "owner": "সরকারি"}],
    "contacts": [
        {"district_id": TEST, "label": "সদর হাসপাতাল", "type": "হাসপাতাল", "phone": "০২-৪৭৮৮০০০০", "checked": "২৯ ডিসেম্বর ২০২৬"},
        {"district_id": TEST, "label": "সদর থানা", "type": "থানা", "phone": "০২-৪৭৮৮০০০১"},
    ],
    "places": [
        {"district_id": TEST, "name": "পুরোনো ঘাট", "where": "উত্তরপাড়া", "text": "নদীর ঘাট।", "upazila_id": "উত্তরপাড়া", "photo": "ghat"},
        {"district_id": TEST, "name": "ছোট বাগান", "text": "একটি বাগান।", "photo": "small.jpg"},
    ],
    "foods": [{"district_id": TEST, "name": "মিষ্টি", "text": "দুধের মিষ্টি।", "photo": "nocredit.jpg"}],
    "facts": [{"topic": "শুরু", "title_bn": "পরীক্ষার কথা", "bn": "এটি পরীক্ষার বাক্য।", "source_title": "পরীক্ষা", "source_url": "https://example.org"}],
    "quiz": [
        {"ask": "এক আর এক কত?", "answer": "দুই", "wrong1": "তিন", "wrong2": "চার", "wrong3": "পাঁচ", "text": "এক আর এক দুই।",
         "source_title": "পরীক্ষা", "source_url": "https://example.org"},
        {"ask": "দুই আর দুই কত?", "answer": "চার", "wrong1": "চার", "wrong2": "ছয়", "wrong3": "সাত", "text": "দুই আর দুই চার।",
         "source_title": "পরীক্ষা", "source_url": "https://example.org"},
    ],
    "clues": [
        {"district_id": TEST, "bn": "এই জেলা শুধু পরীক্ষার খাতায় আছে।", "kind": "ইতিহাস", "tier": "১", "shared_with": "ঢাকা", "confidence": "হ্যাঁ",
         "source_title": "পরীক্ষা", "source_url": "https://example.org"},
        {"district_id": TEST, "bn": "পরীক্ষাপুর জেলার নাম এতে আছে।", "kind": "ইতিহাস", "tier": "২", "source_title": "পরীক্ষা", "source_url": "https://example.org"},
    ],
}  # fmt: skip


class MadeUpDistrict(Folder):
    def setUp(self) -> None:
        super().setUp()
        atlas = read(self.root, ATLAS)
        old = next(d for d in atlas["districts"] if d["id"] == "04")
        atlas["districts"].append({**old, "id": "99", "slug": "testpur", "name": TEST, "name_en": "Testpur"})
        write(self.root, ATLAS, atlas)
        areas = read(self.root, AREAS)
        for i, bn_, en in (("30990001", "পরীক্ষাপুর সদর", "Testpur Sadar"), ("30990002", "উত্তরপাড়া", "Uttarpara")):
            areas["upazilas"].append({"id": i, "district_id": "99", "slug": en.lower(), "name": {"bn": bn_, "en": en}, "order": 1})
        write(self.root, AREAS, areas)
        place = {"id": "home", "page": "/", "shows": "a test", "min": "1200 x 900"}
        write(self.root, PLACES, [place, {**place, "id": TOP, "large": True}])
        write_book(self.root / BOOK, Places(App(self.root)), ROWS)
        self.type_like_a_person()
        self.photos()

    def type_like_a_person(self) -> None:
        """A share typed as a number, and one district cell merged over two rows."""
        book = load_workbook(self.root / BOOK)
        cell = book["একনজরে"]["C3"]
        cell.value, cell.number_format = 0.82, "0%"
        book["অন্যান্য সংস্থা"].merge_cells("A3:A4")
        book.save(self.root / BOOK)

    def photos(self) -> None:
        folder = self.root / "intake/photos/testpur"
        folder.mkdir(parents=True)
        (folder.parent / "pages").mkdir()
        picture = Image.effect_mandelbrot((1600, 1000), (-2, -1, 1, 1), 40).convert("RGB")
        (self.root / "public/photos").mkdir(parents=True)
        for name in ("hero_93", "hero_old"):
            picture.resize((60, 40)).save(self.root / f"public/photos/{name}.webp")
        camera = Image.Exif()
        camera[274] = 6  # lying on its side
        camera[271] = "Test Phone"
        picture.save(folder / "Big River.JPG", exif=camera)
        for name in ("ghat.jpg", "nocredit.jpg", "unused.jpg"):
            picture.save(folder / name)
        picture.resize((400, 250)).save(folder / "small.jpg")
        picture.save(folder.parent / "pages/home.png")
        picture.save(folder.parent / f"pages/{TOP}.png")
        lines = [f"testpur/{n},পরীক্ষক,CC0,হ্যাঁ" for n in ("Big River.JPG", "ghat.jpg", "small.jpg", "unused.jpg")]
        heads = "ছবির ফাইল,কার তোলা,ব্যবহারের শর্ত,ছবির মানুষের অনুমতি"
        (folder.parent / "credits.csv").write_text("\n".join([heads, *lines, "pages/home.png,পরীক্ষক,,", f"pages/{TOP}.png,পরীক্ষক,,"]), "utf-8-sig")

    def everything(self) -> dict[str, bytes]:
        return {str(p.relative_to(self.root)): p.read_bytes() for p in self.root.rglob("*") if p.is_file()}

    def test_the_whole_way(self) -> None:
        before = self.everything()
        code, checked = run(self.root, "--check")
        self.assertEqual(code, 1)
        self.assertEqual(before, self.everything(), "--check changed a file")

        code, said = run(self.root)
        self.assertEqual(code, 1)
        fix = lambda text: text.split("To look at")[0]
        self.assertEqual(fix(said), fix(checked), "the check says the same as the real run")
        for words in (
            'পরিচয়, row 4: no district "পরিক্ষাপুর". Did you mean পরীক্ষাপুর?',
            'একনজরে, row 4 (পরীক্ষাপুর): "কত" is still a blank to fill in',
            'কর্মসূচি, row 3 (পরীক্ষাপুর): "কী কাজ হয়" holds a mobile number',
            'কর্মসূচি, row 6 (পরীক্ষাপুর): "কর্মসূচির নাম" is typed in an old font such as SutonnyMJ ("Avgv‡`i KvR Pj‡Q"). Convert it to Unicode; the row is left out',
            "কর্মসূচি, row 5 (পরীক্ষাপুর): the same as কর্মসূচি, row 3",
            '"report 2026.pdf" is a file name',
            'no upazila "উত্তরপাড়ো" in this district. Did you mean উত্তরপাড়া?',
            'photo "college.jpg" is not in intake/photos/testpur/',
            'photo "small.jpg" is too small: 400 x 250',
            'photo "nocredit.jpg" has no credit',
            "কুইজ, row 4: two of the four answers are the same",
            "সূত্র, row 4 (পরীক্ষাপুর): the clue names the district",
        ):
            self.assertIn(words, fix(said))
        for words in ("has 300 characters", "1 of 2 numbers have no date", "unused.jpg: no row names this photo", "no page names hero_old any more", "the page shows one winner", "is in English"):
            self.assertIn(words, said)
        self.assertNotIn("hero_93 any more", said)

        guide = read(self.root, GUIDE.format("99"))
        self.assertEqual((guide["draft"], guide["portal_url"], guide["rivers"]), (False, "https://www.example.org", ["এক নদী", "দুই নদী"]))
        self.assertEqual(guide["glance"], [{"label": "নারী", "value": "৮২%"}])
        self.assertEqual([p["name"] for p in guide["programmes"]], ["প্রথম কাজ", "দ্বিতীয় কাজ"])
        self.assertIsNone(guide["programmes"][0]["text"], "a private number stays out")
        self.assertEqual([r["url"] for r in guide["reports"]], ["https://example.org/a.pdf", None])
        self.assertEqual(guide["award"], {"name": "এবারের জন", "role": "পদ", "year": 2026, "years_at_brac": 12})
        self.assertEqual(guide["risk"]["hazards"], [{"name": "বন্যা", "note": None, "level": 4, "upazila_ids": ["30990001", "30990002"]}])
        self.assertEqual((guide["ngos"], guide["ngo_note"]), (["এক সংস্থা", "দুই সংস্থা"], "মোট ২টি"))
        self.assertEqual(guide["routes"][0]["mode"], "rail")
        self.assertEqual(guide["contacts"], [*NATIONAL, {"label": "সদর হাসপাতাল", "type": "hospital", "phone": "0247880000"}])
        self.assertEqual([bool(p["photo"]) for p in guide["places"]], [True, False])
        self.assertEqual((guide["initiatives"], guide["foods"][0]["photo"]), (None, None))
        self.same_shape(read(ROOT, GUIDE.format("82")), guide)

        district = read(self.root, ATLAS)["districts"][-1]
        self.assertTrue(district["has_guide"])
        self.picture(district["picture"], (750, 1200), hero=True)
        self.picture(guide["places"][0]["photo"], (1200, 750))
        self.picture(read(self.root, PAGE_PHOTOS)["home"], (1200, 750))
        top = read(self.root, PAGE_PHOTOS)[TOP]
        self.picture(top, (1200, 750), hero=True)
        for name in (HOME_PHOTO, "index.html"):
            self.assertIn(top["src"], (self.root / name).read_text("utf-8"), "home opens with BRAC's photo")
        self.assertLessEqual({district["picture"]["src"], top["src"]}, set(read(self.root, LIGHTS)))
        self.assertEqual(read(self.root, FACTS)[-1]["use"], ["about"])
        self.assertEqual([q["ask"] for q in read(self.root, QUIZ)], ["এক আর এক কত?"])
        self.assertEqual([c["shared_with"] for c in read(self.root, CLUES) if c["district_id"] == "99"], [["26"]])
        self.assertIn("Testpur", (self.root / OUT).read_text("utf-8"))

        again = self.everything()
        run(self.root)
        self.assertEqual(again, self.everything(), "a second run changes nothing")
        shutil.rmtree(self.root / "intake/photos/testpur")
        run(self.root)
        self.assertEqual(guide, read(self.root, GUIDE.format("99")), "without the originals the app keeps its photos")

    def test_a_later_file_with_less_in_it(self) -> None:
        """Only one sheet, one row, most cells empty: nothing else may get lost."""
        run(self.root)
        before = read(self.root, GUIDE.format("99"))
        rows = {
            "places": [{"district_id": TEST, "name": "পুরোনো ঘাট", "text": "নতুন কথা।", "where": "-"}],
            "risk": [{"district_id": TEST, "name": "বন্যা", "upazila_ids": "উত্তরপাড়া, নেই"}],
        }
        write_book(self.root / "later.xlsx", Places(App(self.root)), rows)
        run(self.root, "--book", str(self.root / "later.xlsx"))
        after = read(self.root, GUIDE.format("99"))
        self.assertEqual(after["places"], [{**before["places"][0], "text": "নতুন কথা।", "where": ""}])
        self.assertEqual(after["risk"], before["risk"], "a wrong name doesn't shorten a list")
        self.assertEqual({**after, "places": 0, "updated_at": 0}, {**before, "places": 0, "updated_at": 0})

    def picture(self, photo: dict, size: tuple[int, int], hero: bool = False) -> None:
        self.assertEqual((photo["width"], photo["height"], photo["sample"]), (*size, False))
        base = self.root / f"public{photo['src']}"
        for end, longest in ((".webp", 1200), ("-600.webp", 600)):
            with Image.open(f"{base}{end}") as im:
                self.assertEqual(max(im.size), longest)
                self.assertFalse(im.getexif(), "what the camera wrote stays out")
        self.assertEqual(Path(f"{base}-mist.webp").exists(), hero)

    def same_shape(self, model, value, at: str = "guide") -> None:
        """The same fields in the same order as BRAC's own district, so no screen has to change."""
        if isinstance(model, dict) and isinstance(value, dict):
            self.assertEqual(list(model), list(value), at)
            for key in model:
                self.same_shape(model[key], value[key], f"{at}.{key}")
        elif isinstance(model, list) and model and value:
            for x in value:
                self.same_shape(model[0], x, f"{at}[]")
        elif model is not None and value is not None:
            self.assertIs(type(model), type(value), at)


# The layout of BRAC's workbook with made-up words.
OWN = {
    "1. District identity": "রাজবাড়ী জেলা\nএক লাইনে পরিচয়",
    "3. BRAC at a glance": "একনজরে ব্র্যাক\n\nমোট কর্মী\n ১০+\n\nনারী : xx%\n\nপুরুষ : ১৮%",
    "4. Administrative map": "মানচিত্রে দেখি",
    "5. BRAC programmes, projects & reports": "ব্র্যাক কর্মসূচি ও প্রকল্প\n\nপ্রথম কাজ\nএক • দুই\nXx জন\n\nদ্বিতীয় কাজ\nXXXXXXX\n\n......\n\nবার্ষিক প্রতিবেদন (Annual Reports)\nবার্ষিক প্রতিবেদন ২০২৪ (PDF)",
    "6. Award": "স্যার ফজলে হাসান আবেদ মূল্যবোধ পুরস্কার বিজয়ী\n\nস্যার ফজলে হাসান আবেদ মূল্যবোধ পুরস্কার ২০২৬\nপরীক্ষার মানুষ\n(ছবি)\nএলাকা ব্যবস্থাপক\nব্র্যাকে কর্মরত : ২২ বছর\nপিন : ১২৩৪৫৬\n(শর্ট স্টোরি)\nএকটি গল্প।",
    "7. Disaster & climate risks": "দুর্যোগ ও জলবায়ু ঝুঁকি\nভাঙন (অত্যধিক ঝুঁকিপূর্ণ—এক নদী)\nঝড় (মাঝারি ঝুঁকি)\n \nদুই বাক্য। আরেক বাক্য।",
    "8. Key institutions": "গুরুত্বপূর্ণ প্রতিষ্ঠান\n\nএকটি কলেজ\nউচ্চ শিক্ষা • কলেজ\nপুরোনো কলেজ\n(ছবি)",
    "10. Local NGOs": "স্থানীয় এনজিও ও উন্নয়ন সহযোগী\n\nজেলায় ২টি সংস্থা আছে।\n \nপ্রথম সংস্থা, দ্বিতীয় সংস্থা",
    "11. Before Visiting": "জেলায় যাওয়ার আগে জেনে নিন\n\nযাতায়াত ব্যবস্থা ও রুট\nরেলপথ: একটি ট্রেন চলে।\n\nআবাসন ও গেস্টহাউস\nএকটি সরকারি ও একটি বেসরকারি জায়গা আছে।\n\nজরুরি সেবা ও হটলাইন\nসদর হাসপাতাল: ০২-৪৭৮৮০০০০",
    "12. Notable places & food": "দর্শনীয় স্থান ও খাদ্য\n\nদর্শনীয় স্থান\nপুরোনো ঘাট\nগ্রাম, উপজেলা (নদীর ঘাট)।\n(ছবি)\n\nস্থানীয় খাবার ও রেসিপি\nমিষ্টি\nদুধের মিষ্টি\nকোথায় পাওয়া যাবে: বাজারে",
}  # fmt: skip


class OwnWorkbook(unittest.TestCase):
    def setUp(self) -> None:
        self.places = Places(App(ROOT, dry=True))

    def test_each_section_by_its_layout(self) -> None:
        book = Workbook()
        book.active.append(["VISUAL DISTRICT DIRECTORY"])
        book.active.append(["Content type", "Content to populate", "Demo text"])
        for label, text in OWN.items():
            book.active.append([label, "What BRAC asks for", text])
        with tempfile.TemporaryDirectory() as folder:
            book.save(Path(folder) / "own.xlsx")
            rows, marked, notes = convert(Path(folder) / "own.xlsx", self.places)
        bare = {k: [{a: b for a, b in r.items() if a != "district_id"} for r in v] for k, v in rows.items()}
        self.assertEqual(
            bare,
            {
                "identity": [{"line": "এক লাইনে পরিচয়"}],
                "glance": [{"label": "মোট কর্মী", "value": "১০+"}, {"label": "পুরুষ", "value": "১৮%"}],
                "programmes": [{"name": "প্রথম কাজ", "text": "এক, দুই"}, {"name": "দ্বিতীয় কাজ"}],
                "reports": [{"title": "বার্ষিক প্রতিবেদন ২০২৪"}],
                "award": [{"name": "পরীক্ষার মানুষ", "role": "এলাকা ব্যবস্থাপক", "year": "২০২৬", "years_at_brac": "২২"}],
                "risk": [
                    {"name": "ভাঙন", "level": "খুব বেশি", "note": "এক নদী", "risk_text": "দুই বাক্য। আরেক বাক্য।"},
                    {"name": "ঝড়", "level": "মাঝারি"},
                ],
                "institutions": [{"name": "একটি কলেজ", "kind": "উচ্চ শিক্ষা, কলেজ", "text": "পুরোনো কলেজ"}],
                "ngos": [{"name": "প্রথম সংস্থা", "ngo_note": "জেলায় ২টি সংস্থা আছে।"}, {"name": "দ্বিতীয় সংস্থা"}],
                "routes": [{"mode": "রেল", "note": "একটি ট্রেন চলে।"}],
                "stay": [{"name": "একটি সরকারি ও একটি বেসরকারি জায়গা আছে।"}],
                "contacts": [{"label": "সদর হাসপাতাল", "type": "হাসপাতাল", "phone": "০২-৪৭৮৮০০০০"}],
                "places": [{"name": "পুরোনো ঘাট", "where": "গ্রাম, উপজেলা", "text": "নদীর ঘাট।"}],
                "foods": [{"name": "মিষ্টি", "text": "দুধের মিষ্টি", "where": "বাজারে"}],
            },
        )
        self.assertEqual(marked, {("routes", 0), ("stay", 0), ("contacts", 0)})
        self.assertIn(("award", "রাজবাড়ী", "story"), notes)
        self.assertNotIn("১২৩৪৫৬", str(rows), "a PIN is not copied")

    @unittest.skipUnless(os.environ.get("BRAC_FILES"), "BRAC's files are not in the repo: set BRAC_FILES")
    def test_brac_s_own_words(self) -> None:
        """What the app shows for Rajbari and Tangail is what stands in BRAC's workbook."""
        rows, _, _ = convert(Path(os.environ["BRAC_FILES"]) / "VISUAL DISTRICT DIRECTORY_data.xlsx", self.places)
        app = App(ROOT, dry=True)
        ours = Guides(app, self.places, Photos(app, ROOT / "no photos", self.places, Report()), Report()).rows(["82", "93"])
        one = lambda x: unicodedata.normalize("NFC", x or "")
        for sheet, keys in {
            "identity": ("line",), "programmes": ("name", "text"), "reports": ("title",), "risk": ("name", "level", "note", "risk_text"),
            "institutions": ("name", "kind", "text"), "initiatives": ("name", "text"), "ngos": ("name",), "places": ("name", "text"),
            "foods": ("name", "text", "where"), "award": ("name", "year", "years_at_brac"), "glance": ("label", "value"),
        }.items():  # fmt: skip
            said = {(r["district_id"], *(one(r.get(k)) for k in keys)) for r in ours[sheet]}
            for row in rows.get(sheet, []):
                line = (row["district_id"], *(one(row.get(k)) for k in keys))
                # Tangail's one figure stayed out of the app: the rest of its list is "xx".
                if line[:2] != ("টাঙ্গাইল", one("চলমান কর্মসূচি")):
                    self.assertIn(line, said, sheet)


class NothingPrivate(unittest.TestCase):
    def test_finds_them_however_they_are_written(self) -> None:
        for text in ("০১৭১২-৩৪৫৬৭৮", "+880 1712 345678", "01712345678", "Mobile - 017123456789", "a.b@brac.net", "পিন : ২০২০২১"):
            self.assertTrue(private(text), text)
        for text in ("১৯৮৪ সালের ১ মার্চ", "০২৪৭৮৮০৭২২২", "https://www.rajbari.gov.bd", "৩,৫০,০০০"):
            self.assertFalse(private(text), text)

    def test_none_in_the_files_the_app_reads(self) -> None:
        self.assertFalse(private((ROOT / OUT).read_text("utf-8")))
        guides = [GUIDE.format(p.stem) for p in (ROOT / GUIDE).parent.glob("*.json")]
        for name in (ATLAS, CENTRES, CLUE_BANK, FACTS, CLUES, QUIZ, *guides):
            value = read(ROOT, name)
            if name in guides:
                del value["contacts"]  # official numbers, checked by hand; a police station's is a mobile one
            for text in strings(value):
                self.assertFalse(private(text), f"{name}: {text[:60]}")

    def test_none_in_the_workbook(self) -> None:
        book = load_workbook(ROOT / BOOK)
        for sheet in SHEETS:
            for col in book[sheet.title].iter_cols():
                if not shown(col[0]).startswith("নম্বর *"):
                    for cell in col:
                        self.assertFalse(private(shown(cell)), f"{sheet.title} {cell.coordinate}")


def strings(value):
    if isinstance(value, str):
        yield value
    for x in value.values() if isinstance(value, dict) else value if isinstance(value, list) else ():
        yield from strings(x)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    unittest.main()
