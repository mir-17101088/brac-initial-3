"""BRAC's content into the app. What to do when something arrives: docs/WIRE-UP.md.

  python scripts/intake.py --check         look at intake/brac-content.xlsx and intake/photos, change nothing
  python scripts/intake.py                 the same, and write what the app reads
  python scripts/intake.py --template      write the workbook anew, filled with what the app has now
  python scripts/intake.py --from-brac X   turn BRAC's own workbook (one column per district) into ours
  python scripts/intake.py --missing       only write docs/PLACEHOLDERS.md again
  --book X takes another workbook, --all prints every line of a long report

Needs Python 3.11 or newer with openpyxl and Pillow."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from zipfile import BadZipFile

from openpyxl.utils.exceptions import InvalidFileException

from brac.book import Reader, write_book
from brac.common import ATLAS, GUIDE, App, Places, Report
from brac.guides import Contents, Guides
from brac.missing import write_missing
from brac.own_workbook import convert, say
from brac.photos import Photos
from brac.rebuild import rebuild
from brac.sheets import SHEETS

BOOK = "intake/brac-content.xlsx"
CONVERTED = "intake/from-brac.xlsx"
SHOWN = 40


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--check", action="store_true")
    p.add_argument("--template", action="store_true")
    p.add_argument("--missing", action="store_true")
    p.add_argument("--all", action="store_true")
    p.add_argument("--from-brac", metavar="FILE", type=Path)
    p.add_argument("--book", metavar="FILE", type=Path, help=f"another workbook than {BOOK}")
    p.add_argument("--root", type=Path, default=Path(__file__).resolve().parent.parent, help="for the tests")
    args = p.parse_args(argv)

    app = App(args.root, dry=args.check)
    places, report = Places(app), Report()
    book = args.book or args.root / BOOK
    if args.missing:
        write_missing(app, places)
        return summary(app, report, [], args.all)
    if args.from_brac:
        target = args.root / CONVERTED
        rows, marked, notes = convert(args.from_brac, places)
        titles = {s.key: s.title for s in SHEETS}
        write_book(target, places, rows, say(notes, titles, 0), marked)
        print(f"Written: {CONVERTED}, {len(rows['identity'])} districts, {sum(map(len, rows.values()))} rows, {len(marked)} of them yellow.")
        print("\nTo settle first (the same list stands in the workbook, in Bangla):")
        print(*(f"  {x}" for x in say(notes, titles, 1)), sep="\n")
        print(f"\nNext: python scripts/intake.py --book {CONVERTED} --check")
        return 0
    if args.template:
        return template(app, places, report, book)
    if not book.exists():
        print(f"There is no {book}. Make one with: python scripts/intake.py --template")
        return 2

    photos = Photos(app, args.root / "intake/photos", places, report)
    read = Reader(places, report).read(book)
    guides = Guides(app, places, photos, report)
    guides.take(read)
    Contents(app, places, report).take(read)
    photos.left_over()
    made = photos.convert()
    done = [f"{name}: {', '.join(what)}" for name, what in guides.changes.items()]
    if made:
        done.append(f"{made} photos in two sizes")
    for name in photos.unnamed():
        report.see("public/photos", f"no page names {name} any more; delete its files")
    done += rebuild(app, report, set(app.changed))
    write_missing(app, places)
    districts = {r.district_id for rows in read.rows.values() for r in rows if r.district_id}
    print(f"Read: {sum(map(len, read.rows.values()))} rows, {len(districts)} districts, {len(photos.files)} photos.")
    return summary(app, report, done, args.all)


def template(app: App, places: Places, report: Report, book: Path) -> int:
    ids = [d["id"] for d in places.districts if app.has(GUIDE.format(d["id"]))]
    photos = Photos(app, app.root / "intake/photos", places, report)
    rows = {**Guides(app, places, photos, report).rows(ids), **Contents(app, places, report).rows(ids)}
    if book.exists():
        book.replace(book.with_suffix(".before.xlsx"))
        print(f"The old workbook is now {book.with_suffix('.before.xlsx').name}.")
    write_book(book, places, rows)
    print(f"Written: {book.name}, {sum(map(len, rows.values()))} rows, {len(ids)} districts.")
    return 0


def summary(app: App, report: Report, done: list[str], whole: bool) -> int:
    for title, lines in (
        ("To fix (left out until then)", report.fix),
        ("To look at (went in as it is)", report.look),
        ("Would change" if app.dry else "Written", [*done, *(c for c in app.changed if not c.startswith(GUIDE[:30]) and c != ATLAS)]),
    ):
        if lines:
            print(f"\n{title}: {len(lines)}")
            shown = lines if whole else lines[:SHOWN]
            print(*(f"  {x}" for x in shown), sep="\n")
            if len(lines) > len(shown):
                print(f"  ... and {len(lines) - len(shown)} more (--all shows them)")
    if not app.changed:
        print("\nNothing changes: the app already has all of it.")
    return 1 if report.fix else 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except PermissionError as e:
        raise SystemExit(f"{e.filename} is open in another program. Close it there and run this again.")
    except FileNotFoundError as e:
        raise SystemExit(f"There is no file {e.filename}")
    except (BadZipFile, InvalidFileException):
        raise SystemExit("This is not an Excel workbook (.xlsx). Save it as one and run this again.")
