"""The proof that a new centre list goes in safely: python scripts/test_centres.py

Made-up centres at real spots, against the app's own maps. With BRAC's real lists as well when the
variable BRAC_FILES names the folder they lie in."""

from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path

from openpyxl import Workbook

from brac.common import ATLAS, CENTRES, App
from centres import Lists, Settled, address, count, read_lists

ROOT = Path(__file__).resolve().parent.parent
HEADS = ["sl", "code", "service_point_name", "service_point_type", "district", "upazila_thana", "latitude", "longitude",
         "coordinate_quality", "address_details", "contact"]  # fmt: skip
SURE, ABOUT, LOST = "Google Maps pin — verified", "Approximate (union centroid)", "Not captured"
BRANCH, AAF, BLC = "Microfinance Branch", "Artisan Production Centre", "Training & Learning Centre"
FIRST = [
    [1, "10", "Same Place", BRANCH, "Rajbari", "Pangsha", 23.79, 89.42, SURE, "Main road, Phone- 01712345678", "x@brac.net"],
    [2, "11", "Other Number", BRANCH, "Rajbari", "", 23.757, 89.644, SURE, None, None],
    [3, "12", "Moved Away", BRANCH, "Rajbari", "", 23.76, 89.66, SURE, None, None],
    [4, "13", "Brand New", BRANCH, "Rajbarri", "", 23.75, 89.65, ABOUT, None, None],
    [5, "14", "Next Door", BRANCH, "Rajbari", "", 23.70, 89.80, SURE, None, None],
    [6, "15", "Far From Home", BRANCH, "Sylhet", "", 23.757, 89.644, SURE, None, None],
    [7, None, "Kiosk", "Moon Base", "Dhaka", "Dhanmondi", 23.746, 90.376, SURE, None, None],
    [8, None, "BRAC Learning Centre, Khulna", BLC, "Khulna", "", 22.8565, 89.5326, SURE, None, None],
    [9, None, "Ayesha Abed Foundation, Pabna", AAF, "Pabna", "", 24.0779, 89.3612, LOST, None, None],
]  # fmt: skip
SECOND = {
    "BLC": [["Khulna", "Khulna", "BRAC Learning Centre Khulna", "House 1", 22.8952, 89.529, "https://maps.example/khulna"]],
    "AAF": [["Pabna", "Pabna", "Aysha Abed Foundation, Pabna ", "Bypass Road", 24.069, 89.2213, "https://maps.example/pabna"]],
    "BRAC Nursery": [
        ["Rajbari", "Rajbari", "BRAC Nursery ( Test)", "Main Road, Mobile: 01812-345678", 23.75, 89.65, "https://maps.example/test"],
        ["Rajbari", "Rajbari", "BRAC Nursery Elsewhere", None, 23.75, 89.65, "https://maps.example/elsewhere"],
    ],
}
PINS = {
    "https://maps.example/khulna": (22.8567, 89.5327), "https://maps.example/pabna": (24.0062, 89.2372),
    "https://maps.example/test": (23.757, 89.644), "https://maps.example/elsewhere": (24.8949, 91.8687),
}  # fmt: skip


def save(path: Path, sheets: dict[str, list[list]]) -> Path:
    book = Workbook()
    book.remove(book.active)
    for title, rows in sheets.items():
        ws = book.create_sheet(title)
        for row in rows:
            ws.append(row)
    book.save(path)
    return path


def old(i: str, code: str, name: str, lat: float, lon: float) -> dict:
    return {"id": i, "code": code, "name": name, "type": "mf", "kind": BRANCH, "district_id": "82", "upazila": "", "area": None,
            "address": None, "lat": lat, "lon": lon, "x": 0, "y": 0, "position": "exact"}  # fmt: skip


class NewList(unittest.TestCase):
    def setUp(self) -> None:
        heads = ["District", "Location", "Name", "Address", "Latitude", "Longitude", "Google Map Link "]
        with tempfile.TemporaryDirectory() as folder:
            one = save(Path(folder) / "one.xlsx", {"Service points": [HEADS, *FIRST]})
            two = save(Path(folder) / "two.xlsx", {k: [[k], heads, *v] for k, v in SECOND.items()})
            first, second, names = read_lists([one, two])
        self.assertEqual((len(first), len(second), names), (9, 4, ["one.xlsx", "two.xlsx"]))
        self.app, self.rows = App(ROOT, dry=True), (first, second)
        self.lists = Lists(self.app, first, second)
        before = [
            old("1", "10", "Same Place", 23.79, 89.42),
            old("77", "11", "Other number", 23.757, 89.644),
            old("3", "12", "Moved Away", 23.78, 89.66),
            old("4", "99", "Closed Since", 23.75, 89.65),
        ]
        self.done = Settled(self.lists, before, self.lists.new)
        self.by_name = {c["name"]: c for c in self.done.centres}

    def test_ids_stay_with_their_centres(self) -> None:
        ids = {n: c["id"] for n, c in self.by_name.items()}
        self.assertEqual((ids["Same Place"], ids["Other Number"], ids["Moved Away"]), ("1", "77", "3"))
        self.assertEqual([c["name"] for c in self.done.gone], ["Closed Since"])
        self.assertNotIn(ids["Brand New"], ("4", "77"), "a new centre never gets the number of a closed one")
        self.assertEqual(len(set(ids.values())), len(ids))
        self.assertEqual([r[1] for r in self.done.changed["moved"]], ["Moved Away"])

    def test_how_far_a_pin_is_trusted(self) -> None:
        said = {n: c["position"] for n, c in self.by_name.items()}
        self.assertEqual(said["Same Place"], "exact")
        self.assertEqual(said["Brand New"], "approximate")
        self.assertEqual(said["Next Door"], "approximate", "just across the border of its district")
        self.assertEqual(said["Far From Home"], "unknown", "no light 250 km from its district")
        self.assertEqual([r[1] for r in self.lists.notes["outside"]], ["Next Door", "Far From Home"])

    def test_the_second_list_only_fills_gaps(self) -> None:
        khulna, pabna = self.by_name["BRAC Learning Centre, Khulna"], self.by_name["Ayesha Abed Foundation, Pabna"]
        self.assertEqual((khulna["lat"], khulna["position"]), (22.8565, "exact"))
        self.assertEqual((pabna["lat"], pabna["position"]), (24.069, "approximate"))
        new = self.lists.new
        self.assertEqual([(c["id"], c["name"], c["type"], c["position"]) for c in new], [
            ("nursery-test", "BRAC Nursery (Test)", "nursery", "approximate"),
            ("nursery-elsewhere", "BRAC Nursery Elsewhere", "nursery", "approximate"),
        ])  # fmt: skip

    def test_the_pins_behind_the_links(self) -> None:
        lists = Lists(self.app, *self.rows, PINS)
        by_name = {c["name"]: c for c in [*lists.centres, *lists.new]}
        self.assertEqual((lists.pins_used, lists.pins_good, lists.pins_tried), (True, 1, 1))
        said = {n: (c["lat"], c["position"]) for n, c in by_name.items()}
        self.assertEqual(said["BRAC Learning Centre, Khulna"], (22.8565, "exact"), "the main list wins where it is sure")
        self.assertEqual(said["Ayesha Abed Foundation, Pabna"], (24.0062, "exact"))
        self.assertEqual(said["BRAC Nursery (Test)"], (23.757, "exact"))
        self.assertNotIn("BRAC Nursery Elsewhere", said, "its pin stands in Sylhet, the list says Rajbari")
        self.assertEqual([r[0] for r in lists.notes["kept out"]], ["BRAC Nursery Elsewhere"])

    def test_pins_that_dont_agree_are_not_used(self) -> None:
        lists = Lists(self.app, *self.rows, {**PINS, "https://maps.example/khulna": (22.9, 89.6)})
        by_name = {c["name"]: c for c in [*lists.centres, *lists.new]}
        self.assertFalse(lists.pins_used)
        self.assertEqual((by_name["Ayesha Abed Foundation, Pabna"]["lat"], by_name["Ayesha Abed Foundation, Pabna"]["position"]), (24.069, "approximate"))
        self.assertEqual(by_name["BRAC Nursery (Test)"]["position"], "approximate")
        self.assertEqual([r[1] for r in lists.notes["pins apart"]], ["BRAC Learning Centre, Khulna"])

    def test_words(self) -> None:
        self.assertEqual(self.by_name["Same Place"]["area"], "পাংশা")
        self.assertEqual(self.by_name["Brand New"]["district_id"], "82", "a misspelled district is guessed, and reported")
        self.assertEqual(self.lists.notes["district names"][0][1:], ["Rajbarri", "Rajbari"])
        self.assertEqual((self.by_name["Kiosk"]["type"], self.lists.notes["new kinds"]), ("other", [["Moon Base", "Kiosk"]]))

    def test_no_private_numbers(self) -> None:
        self.assertEqual(self.by_name["Same Place"]["address"], "Main road")
        self.assertEqual(self.lists.new[0]["address"], "Main Road")
        self.assertEqual(address("House 5, Road 12, Mobile: +880 1712-345678, Dhaka"), "House 5, Road 12, Dhaka")
        self.assertEqual(address("Dist- Rajbari , Mobile - 0171234567890"), "Dist- Rajbari", "typed with too many digits")
        self.assertEqual(address("Holding 12-345-6789-01, Sadar"), "Holding 12-345-6789-01, Sadar")
        self.assertIsNone(address("write to a.b@brac.net"))

    def test_counts_come_from_the_list(self) -> None:
        atlas = self.app.read(ATLAS)
        count(atlas, self.done.centres)
        self.assertEqual((atlas["service_point_total"], sum(d["point_total"] for d in atlas["districts"])), (9, 9))
        self.assertEqual({t["id"]: t["count"] for t in atlas["point_types"] if t["count"]}, {"mf": 6, "blc": 1, "aaf": 1, "other": 1})


@unittest.skipUnless(os.environ.get("BRAC_FILES"), "BRAC's files are not in the repo: set BRAC_FILES")
class RealList(unittest.TestCase):
    def test_every_centre_keeps_its_id(self) -> None:
        folder = Path(os.environ["BRAC_FILES"])
        app = App(ROOT, dry=True)
        first, second, _ = read_lists([folder / "brac-service-points.xlsx", folder / "AARONG _ AAF_ BLC.xlsx"])
        lists = Lists(app, first, second)
        before = app.read(CENTRES)
        done = Settled(lists, before, lists.new)
        self.assertEqual((done.new, done.gone), ([], []))
        self.assertEqual([c["id"] for c in done.centres], [c["id"] for c in before])
        same = ("name", "type", "kind", "code", "district_id", "upazila", "area")
        self.assertEqual([[c[k] for k in same] for c in done.centres], [[c[k] for k in same] for c in before])


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    unittest.main()
