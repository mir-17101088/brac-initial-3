"""The exact pins behind the Google Maps links in BRAC's second list of places.

  python -I scripts/map_links.py --check   list the links, open nothing
  python -I scripts/map_links.py           ask each link once where it leads, write the pins

Run on 30 December 2026, with the client's designer's permission for exactly these links. The list's own
latitude and longitude are the middle of a map window, not the pin; the link beside each place leads to the
pin. A short link answers with the address of the place; only that address is read, never the page. In it the
pin is !3d<latitude>!4d<longitude>. The numbers after @ are the middle of the window again: they are not used.

It opens nothing but the links in the file, and of those only Google's own map addresses, one at a time with a
pause. If Google asks for consent, suspects a robot or refuses, it stops for good and keeps what it has. A link
that stands in the table already is not asked again. Standard library only, no sign-in."""

from __future__ import annotations

import argparse
import csv
import datetime
import http.client
import re
import sys
import time
import xml.etree.ElementTree as xml
import zipfile
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
LIST = ROOT / "intake/centres/AARONG _ AAF_ BLC.xlsx"
TABLE = ROOT / "data-pipeline/sources/map-pins.csv"
HEADS = ["sheet", "row", "district", "place", "link", "found", "lat", "lon", "read_on", "address"]
PAUSE = 2.0
CLIENT = "map-link-reader/1.0"

MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
NUMBER = r"-?\d{1,3}\.\d+"


class Refused(Exception):
    """Google wants something from a person. Nobody works round that."""


def allowed(link: str) -> bool:
    to = urlsplit(link)
    if to.scheme != "https":
        return False
    if to.hostname == "maps.app.goo.gl":
        return len(to.path) > 1
    if to.hostname == "goo.gl":
        return to.path.startswith("/maps/")
    return to.hostname in ("www.google.com", "google.com") and re.match(r"/maps(/|$)", to.path) is not None


def rows(book: zipfile.ZipFile):
    """Every row with a link: sheet, row, district, place, link."""
    texts = ["".join(t.text or "" for t in si.iter(MAIN + "t")) for si in xml.fromstring(book.read("xl/sharedStrings.xml"))]
    files = {r.get("Id"): r.get("Target", "") for r in xml.fromstring(book.read("xl/_rels/workbook.xml.rels"))}
    for sheet in xml.fromstring(book.read("xl/workbook.xml")).iter(MAIN + "sheet"):
        path = "xl/" + files[sheet.get(REL + "id")].lstrip("/").removeprefix("xl/")
        heads: dict[str, str] = {}
        for row in xml.fromstring(book.read(path)).iter(MAIN + "row"):
            cells = {}
            for c in row.iter(MAIN + "c"):
                v = c.find(MAIN + "v")
                if v is None or not v.text:
                    continue
                said = texts[int(v.text)] if c.get("t") == "s" else v.text
                cells[re.sub(r"\d", "", c.get("r", ""))] = re.sub(r"\s+", " ", said).strip()
            if not heads and "Latitude" in cells.values():
                heads = {name: at for at, name in cells.items()}
                continue
            link = next((x for x in cells.values() if re.match(r"https?://", x)), None)
            if heads and link:
                said = lambda *names: next((cells[heads[n]] for n in names if n in heads and cells.get(heads[n])), "")  # noqa: E731, B023
                yield [(sheet.get("name") or "").strip(), row.get("r"), said("District"), said("Name", "Outlet Name", "Location"), link]


def ask(link: str) -> str:
    """Where a link leads, read from the answer's Location line alone. At most three steps."""
    at = link
    for _ in range(3):
        to = urlsplit(at)
        line = http.client.HTTPSConnection(to.hostname, timeout=20)
        try:
            line.request("GET", to.path + (f"?{to.query}" if to.query else ""), headers={"User-Agent": CLIENT})
            answer = line.getresponse()
            status, onward = answer.status, answer.getheader("Location")
        finally:
            line.close()
        if status in (403, 429) or status >= 500:
            raise Refused(f"answer {status}")
        if status not in (301, 302, 303, 307, 308) or not onward:
            return at if status == 200 else ""
        if re.search(r"//consent\.|/sorry/|accounts\.google", onward):
            raise Refused("a consent page or a robot check")
        if re.search(r"!3d|/maps/(search|place)/", onward) or not allowed(onward):
            return onward
        at = onward
        time.sleep(PAUSE)
    return at


def pin(address: str) -> tuple[str, str, str]:
    """("pin", lat, lon), or ("point", ...) where the link was made for a bare point, or ("no pin", "", "")."""
    text = unquote(address)
    found = set(re.findall(rf"!3d({NUMBER})!4d({NUMBER})", text))
    if len(found) == 1:
        return "pin", *found.pop()
    if not found:
        bare = re.search(rf"/maps/(?:search|place)/({NUMBER}),[+\s]*({NUMBER})(?=[/?]|$)", text)
        if bare:
            return "point", bare[1], bare[2]
    return "no pin", "", ""


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    with zipfile.ZipFile(LIST) as book:
        wanted = list(rows(book))
    known = {}
    if TABLE.exists():
        with TABLE.open(encoding="utf-8", newline="") as f:
            known = {r["link"]: r for r in csv.DictReader(f)}
    table = []
    stopped = ""
    for sheet, row, district, place, link in wanted:
        entry = known.get(link) or dict.fromkeys(HEADS, "")
        entry.update(sheet=sheet, row=row, district=district, place=place, link=link)
        table.append(entry)
        if entry["found"] or args.check or stopped:
            continue
        if not allowed(link):
            entry["found"] = "not opened: not a Google Maps address"
            continue
        try:
            leads = ask(link)
        except (Refused, OSError, http.client.HTTPException) as why:
            stopped = f"{type(why).__name__}: {why}"
            continue
        entry["found"], entry["lat"], entry["lon"] = pin(leads)
        # What follows the question mark names the phone that shared the link, not the place.
        entry["address"], entry["read_on"] = leads.split("?")[0], datetime.date.today().isoformat()
        print(f"{len(table):>3}  {entry['found']:<7} {entry['lat']:>11} {entry['lon']:>11}  {place}")
        time.sleep(PAUSE)
    if args.check:
        for e in table:
            print(f"{e['sheet']:<20} {e['row']:>3} {'open' if allowed(e['link']) else 'LEAVE'} {e['link']}  {e['place']}")
        print(f"{len(table)} links, {sum(allowed(e['link']) for e in table)} to open")
        return 0
    with TABLE.open("w", encoding="utf-8", newline="") as f:
        out = csv.DictWriter(f, HEADS)
        out.writeheader()
        out.writerows(table)
    print(f"{len(table)} links, pins {sum(e['found'] in ('pin', 'point') for e in table)}. {TABLE.relative_to(ROOT)}")
    if stopped:
        print(f"Stopped: {stopped}. The rest was not asked.")
    return 1 if stopped else 0


if __name__ == "__main__":
    raise SystemExit(main())
