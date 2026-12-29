"""The workbook: writes the template and reads a filled one, by the table in sheets.py."""

from __future__ import annotations

import io
import math
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path
from typing import Any, Mapping
from zipfile import ZIP_DEFLATED, ZipFile

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from .common import Places, Report, bn, latin, nearest, plain
from .sheets import LISTS, SHEETS, START, Col, Sheet

FONT = "Nirmala UI"
LAST_ROW = 3000
"""How far down the drop-down lists of the template reach. Rows below are read all the same."""

# ---------------------------------------------------------------- writing


def write_book(
    path: Path,
    places: Places,
    rows: Mapping[str, list[dict]],
    notes: list[str] = [],
    marked: set[tuple[str, int]] = frozenset(),
) -> None:
    """`rows`: by sheet key, the cells as text by column key. `notes` get a sheet of their own, and
    the rows in `marked` (sheet key, place in the list) turn yellow."""
    book = Workbook()
    start = book.active
    start.title = "শুরু"
    start.column_dimensions["A"].width = 110
    for i, line in enumerate(START, 1):
        cell = start.cell(i, 1, line)
        cell.font = Font(name=FONT, size=16 if i == 1 else 12, bold=i == 1)
        cell.alignment = Alignment(wrap_text=True, vertical="top")
    if notes:
        ws = book.create_sheet("দেখে নিন")
        ws.column_dimensions["A"].width = 120
        for i, line in enumerate(notes, 1):
            ws.cell(i, 1, line).font = Font(name=FONT, size=11)
            ws.cell(i, 1).alignment = Alignment(wrap_text=True, vertical="top")
    for sheet in SHEETS:
        _write_sheet(book.create_sheet(sheet.title), sheet, rows.get(sheet.key, []), marked)
    ws = book.create_sheet(LISTS)
    for col, (name, wide) in enumerate((("জেলা", 18), ("ছবির ফোল্ডার", 20), ("উপজেলা", 140)), 1):
        ws.cell(1, col, name).font = Font(name=FONT, size=11, bold=True)
        ws.column_dimensions[get_column_letter(col)].width = wide
    for i, d in enumerate(places.districts, 2):
        names = [places.upazila_name(d["id"], u["id"]) for u in places.upazilas.get(d["id"], [])]
        for col, text in enumerate((d["name"], d["slug"], ", ".join(dict.fromkeys(names))), 1):
            ws.cell(i, col, text).font = Font(name=FONT, size=11)
    ws.freeze_panes = "A2"
    path.parent.mkdir(parents=True, exist_ok=True)
    _save(book, path)


def _save(book: Workbook, path: Path) -> None:
    """Excel leaves cells white unless their style says that its fill counts; openpyxl doesn't say so."""
    raw = io.BytesIO()
    book.save(raw)
    with ZipFile(raw) as old, ZipFile(path, "w", ZIP_DEFLATED) as new:
        for name in old.namelist():
            data = old.read(name)
            if name == "xl/styles.xml":
                data = re.sub(rb'fillId="([1-9]\d*)"', rb'fillId="\1" applyFill="1"', data)
            new.writestr(name, data)


def _write_sheet(ws: Any, sheet: Sheet, rows: list[dict], marked: set[tuple[str, int]]) -> None:
    head, grey, yellow = (PatternFill("solid", fgColor=c) for c in ("FFE6E6E6", "FFF6F6F6", "FFFFF2B3"))
    for n, col in enumerate(sheet.cols, 1):
        letter = get_column_letter(n)
        ws.column_dimensions[letter].width = col.wide
        top = ws.cell(1, n, col.name + (" *" if col.need else ""))
        top.font, top.fill = Font(name=FONT, size=12, bold=True), head
        under = ws.cell(2, n, col.help)
        under.font, under.fill = Font(name=FONT, size=10, color="555555"), grey
        under.alignment = Alignment(wrap_text=True, vertical="top")
        offered = f'"{",".join(col.choices)}"' if col.kind == "choice" else None
        if col.kind == "district":
            offered = f"'{LISTS}'!$A$2:$A$65"
        if offered:
            rule = DataValidation(type="list", formula1=offered, allow_blank=not col.need)
            rule.add(f"{letter}3:{letter}{LAST_ROW}")
            ws.add_data_validation(rule)
    for i, row in enumerate(rows):
        for n, col in enumerate(sheet.cols, 1):
            cell = ws.cell(i + 3, n, row.get(col.key) or None)
            cell.font = Font(name=FONT, size=11)
            cell.alignment = Alignment(wrap_text=True, vertical="top")
            if (sheet.key, i) in marked:
                cell.fill = yellow
    ws.row_dimensions[2].height = 4 + 15 * max(math.ceil(len(c.help) / (c.wide * 0.95)) for c in sheet.cols)
    ws.freeze_panes = "B3"


# ---------------------------------------------------------------- reading


@dataclass
class Row:
    where: str
    """"ঝুঁকি, row 7", for the report."""
    district_id: str | None
    values: dict[str, Any]
    photo: str = ""
    open: set[str] = field(default_factory=set)
    """Cells that were empty or wrong: there the app keeps what it has."""


@dataclass
class Book:
    rows: dict[str, list[Row]] = field(default_factory=dict)
    once: dict[tuple[str, str], tuple[str, str]] = field(default_factory=dict)
    """(district, column key) -> (text, where it stands)"""

    def of(self, sheet: str, district_id: str) -> list[Row]:
        return [r for r in self.rows.get(sheet, []) if r.district_id == district_id]

    def note(self, district_id: str, key: str) -> str | None:
        return self.once.get((district_id, key), (None, ""))[0]


# With the 0 in front a digit too few or too many still counts: BRAC's list has nine such numbers.
MOBILE = re.compile(
    r"(?<![\d.])(?:\+?88[\s-]?)?(?:0[\s-]?1[\s-]?[3-9](?:[\s-]?\d){7,10}|1[\s-]?[3-9](?:[\s-]?\d){8})(?!\d)"
    r"|(?:mobile|cell|মোবাইল)[\s.:-]*\+?\d[\d\s-]{5,}",
    re.I,
)
MAIL_OR_PIN = re.compile(r"[^\s@]+@[^\s@]+\.\w+|(?:পিন|\bpin)\s*(?:নম্বর|no)?\s*[:.]?\s*\d{4,}", re.I)
UNFINISHED = re.compile(r"(?<![a-z])x{2,}(?![a-z])|\.{4,}|জনাব এক্স|lorem ipsum", re.I)
# Bangla typed in such a font is stored as "ivRevox †Rjv": signs no English text has, capitals inside words.
OLD_FONT = re.compile("[\u2020\u2021\u02c6\u2030\u0160\u0152\u00a1-\u00ff]|[a-z][A-Z]")
BANGLA = re.compile(r"[\u0980-\u09ff]")


def private(text: str) -> bool:
    """A mobile number, an e-mail address or a PIN, however it is spaced and in either digits."""
    text = latin(text)
    # More gaps than that and it is a drawn outline, not a number.
    mobile = any(len(re.findall(r"[\s-]", m[0])) <= 4 for m in MOBILE.finditer(text))
    return mobile or bool(MAIL_OR_PIN.search(text))


def shown(cell: Any) -> str:
    """The cell as a person sees it: Excel keeps 82% as 0.82."""
    value = cell.value
    if value is None:
        return ""
    if isinstance(value, bool):
        return "হ্যাঁ" if value else "না"
    if isinstance(value, (int, float)):
        form = cell.number_format or ""
        if "%" in form:
            value = round(value * 100, len((re.search(r"\.(0+)", form) or ["", ""])[1]))
        text = f"{value:.10g}" if isinstance(value, float) else str(value)
        return bn(text + ("%" if "%" in form else ""))
    if isinstance(value, (datetime, date)):
        return value.strftime("%Y-%m-%d")
    text = str(value).replace("\u00a0", " ").replace("_x000D_", "")
    return re.sub(r"[ \t]*[\r\n]+\s*", " ", re.sub("[\u200b\ufeff]", "", text)).strip()


class Reader:
    def __init__(self, places: Places, report: Report) -> None:
        self.places, self.report = places, report

    def read(self, path: Path) -> Book:
        file = load_workbook(path, data_only=True)
        titles = {plain(ws.title): ws for ws in file}
        book = Book()
        for sheet in SHEETS:
            ws = titles.pop(plain(sheet.title), None)
            if ws is None:
                self.report.see(sheet.title, "this sheet is not in the workbook; what the app has stays")
            else:
                book.rows[sheet.key] = self._sheet(ws, sheet, book)
        for title in set(titles) - {plain(t) for t in (LISTS, "শুরু", "দেখে নিন")}:
            self.report.see(titles[title].title, "unknown sheet, not read")
        return book

    def _sheet(self, ws: Any, sheet: Sheet, book: Book) -> list[Row]:
        by_name = {plain(c.name): c for c in sheet.cols}
        lines = list(ws.iter_rows())
        top = next((i for i, r in enumerate(lines[:6]) if sum(plain(shown(c)) in by_name for c in r) > 1), None)
        if top is None:
            self.report.wrong(sheet.title, "the headings are gone. Copy the first two rows from a fresh template")
            return []
        at: dict[int, Col] = {}
        for n, cell in enumerate(lines[top]):
            name = shown(cell)
            if plain(name) in by_name:
                at[n] = by_name[plain(name)]
            elif name:
                self.report.see(sheet.title, f'unknown column "{name}", not read')
        for col in sheet.cols:
            if col not in at.values():
                self.report.wrong(sheet.title, f'the column "{col.name}" is gone; its cells count as empty')
        # A district written once over several merged rows means all of them.
        merged = {
            (r, n): ws.cell(area.min_row, area.min_col)
            for area in ws.merged_cells.ranges
            for r in range(area.min_row, area.max_row + 1)
            for n in range(area.min_col - 1, area.max_col)
            if n in at and at[n].kind == "district"
        }
        rows = []
        for line in lines[top + 1 :]:
            texts = {c.key: shown(merged.get((line[0].row, n), line[n])) for n, c in at.items()}
            is_help = any(texts[c.key] and texts[c.key] == c.help for c in at.values())
            if is_help or not any(v for k, v in texts.items() if k != "district_id"):
                continue
            row = self._row(sheet, texts, f"{sheet.title}, row {line[0].row}", book)
            if row:
                rows.append(row)
        self._twice(sheet, rows)
        return rows

    def _row(self, sheet: Sheet, texts: dict[str, str], where: str, book: Book) -> Row | None:
        """None when the row has to stay out. The report says why."""
        district = None
        first = sheet.cols[0]
        if first.kind == "district":
            name = texts.get("district_id", "")
            district = self.places.district(name) if name else None
            if name and not district:
                self.report.wrong(where, f'no district "{name}".{self.places.nearest_district(name)}')
                return None
            if first.need and not district:
                self.report.wrong(where, "no district given; the row is left out")
                return None
            if district:
                where += f" ({self.places.by_id[district]['name']})"
        for col in sheet.once_cols:
            text = self._text(col, texts.get(col.key, ""), where)
            if text and district:
                old = book.once.setdefault((district, col.key), (text, where))
                if old[0] != text:
                    self.report.wrong(where, f'"{col.name}" is given twice with different words; the first one counts ({old[1]})')
        cols = [c for c in sheet.row_cols if c.kind != "district"]
        if not any(texts.get(c.key) for c in cols):
            return None
        row = Row(where, district, {})
        for col in cols:
            text = self._text(col, texts.get(col.key, ""), where)
            cleared = text in ("-", "–", "—") and not col.need
            value = self._value(col, text, row) if text and not cleared else None
            if value is None and col.need:
                if texts.get(col.key):
                    self.report.fix[-1] += "; the row is left out"
                else:
                    self.report.wrong(where, f'"{col.name}" is empty; the row is left out')
                return None
            if value is None and not cleared:
                row.open.add(col.key)
            row.values[col.key] = col.blank if value is None else value
        return row

    def _text(self, col: Col, text: str, where: str) -> str:
        """The text itself, or nothing when it must not go in."""
        if not text:
            return ""
        if col.kind != "phone" and private(text):
            self.report.wrong(where, f'"{col.name}" holds a mobile number, an e-mail address or a PIN. Take it out')
            return ""
        if UNFINISHED.search(text):
            self.report.wrong(where, f'"{col.name}" is still a blank to fill in ("{text[:30]}")')
            return ""
        if col.kind in ("text", "list") and not col.key.startswith("source"):
            if re.fullmatch(r"\d{4}-\d\d-\d\d", text):
                self.report.wrong(where, f'"{col.name}": Excel made a date of it ({text}). Type it again with a \' in front')
                return ""
            if not BANGLA.search(text) and len(re.findall("[A-Za-z]", text)) > 3:
                if OLD_FONT.search(text):
                    self.report.wrong(where, f'"{col.name}" is typed in an old font such as SutonnyMJ ("{text[:30]}"). Convert it to Unicode')
                    return ""
                self.report.see(where, f'"{col.name}" is in English ("{text[:30]}"); the app speaks Bangla')
            if re.search("[0-9]", text):
                self.report.see(where, f'"{col.name}" has English digits ("{text[:30]}"); the app uses Bangla ones')
        if col.limit and len(text) > col.limit:
            self.report.see(where, f'"{col.name}" has {len(text)} characters; over {col.limit} it gets long on a phone')
        return text

    def _value(self, col: Col, text: str, row: Row) -> Any:
        """The value for the app's file; None when it can't be understood (the report says so)."""
        parts = [p.strip() for p in re.split("[,،;\n]", text) if p.strip()]
        match col.kind:
            case "list":
                return list(dict.fromkeys(parts))
            case "choice":
                words = {plain(k): v for k, v in {**col.also, **col.choices}.items()}
                if plain(text) in words:
                    return words[plain(text)]
                self.report.wrong(row.where, f'"{col.name}": "{text}" is not one of {", ".join(col.choices)}')
            case "whole" | "year":
                found = re.fullmatch(r"(\d{1,4})(?:\.0)?", re.sub(r"\s*(?:বছর|সাল)$", "", latin(text)))
                if found:
                    return int(found[1]) if col.kind == "whole" else found[1]
                self.report.wrong(row.where, f'"{col.name}": "{text}" is not a whole number')
            case "upazila" | "upazilas":
                ids = [self._upazila(p, row, col) for p in parts]
                return ids[0] if col.kind == "upazila" else self._found(ids, row, col)
            case "districts":
                ids = {p: self.places.district(p) for p in parts}
                for name in (p for p, i in ids.items() if not i):
                    self.report.wrong(row.where, f'"{col.name}": no district "{name}".{self.places.nearest_district(name)}')
                return self._found(list(ids.values()), row, col)
            case "link":
                return self._link(col, text, row)
            case "phone":
                number = re.sub(r"[\s()-]", "", latin(text))
                if re.fullmatch(r"\+?\d{3,14}", number):
                    if MOBILE.fullmatch(number):
                        self.report.see(row.where, f'"{col.name}" is a mobile number: is it the office\'s own, not a colleague\'s?')
                    return number
                self.report.wrong(row.where, f'"{col.name}": "{text}" is not one phone number')
            case "photo":
                row.photo = text
            case _:
                return text
        return None

    @staticmethod
    def _found(ids: list[str | None], row: Row, col: Col) -> list[str]:
        """One wrong name must not shorten the list that the app has already."""
        if None in ids:
            row.open.add(col.key)
        return [i for i in ids if i]

    def _upazila(self, name: str, row: Row, col: Col) -> str | None:
        found = self.places.upazila(row.district_id or "", name)
        if not found:
            near = self.places.nearest_upazila(row.district_id or "", name)
            self.report.wrong(row.where, f'"{col.name}": no upazila "{name}" in this district.{near}')
        return found

    def _link(self, col: Col, text: str, row: Row) -> str | None:
        link = text if re.match("https?://", text) else f"https://{text}"
        if re.search(r"\.(pdf|docx?|xlsx?|jpe?g|png)$", text, re.I) and "/" not in text:
            self.report.wrong(row.where, f'"{col.name}": "{text}" is a file name. The file needs a place on the web first')
        elif not re.fullmatch(r"https?://[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?", link):
            self.report.wrong(row.where, f'"{col.name}": "{text[:60]}" is not a web address')
        else:
            if re.search(r"(drive|docs)\.google\.com|sharepoint|onedrive", link):
                self.report.see(row.where, f'"{col.name}" may open only for people who have been given access')
            return link
        return None

    def _twice(self, sheet: Sheet, rows: list[Row]) -> None:
        """The pages tell the rows of a section apart by one column, so it can't hold a thing twice."""
        seen: dict[tuple, str] = {}
        for row in list(rows if sheet.unique else []):
            key = (row.district_id, plain(str(row.values.get(sheet.unique))))
            if key in seen:
                self.report.wrong(row.where, f"the same as {seen[key]}; the second one is left out")
                rows.remove(row)
            else:
                seen[key] = row.where


# Used by the export too: what a value looks like in the workbook.
def as_text(col: Col, value: Any, places: Places, district_id: str | None) -> str:
    if value is None or value == []:
        return ""
    match col.kind:
        case "choice":
            return next(k for k, v in col.choices.items() if v == value)
        case "whole" | "year":
            return bn(value)
        case "upazila":
            return places.upazila_name(district_id or "", value)
        case "upazilas":
            return _joined([places.upazila_name(district_id or "", v) for v in value])
        case "districts":
            return _joined([places.by_id[v]["name"] for v in value])
        case "list":
            return _joined(value)
        case "photo":
            return value["src"].removeprefix("/photos/")
        case _:
            return str(value)


def _joined(parts: list[str]) -> str:
    for part in parts:
        if re.search("[,،;\n]", part):
            raise ValueError(f'"{part}" holds a comma and can\'t stand in a list')
    return ", ".join(parts)


__all__ = ["Book", "Reader", "Row", "as_text", "nearest", "private", "write_book"]
