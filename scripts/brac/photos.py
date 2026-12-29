"""BRAC's photos: finds the file a row names, checks its size and credit, and makes the two WebP sizes.
What the camera wrote into the file (place, phone, time) doesn't go along."""

from __future__ import annotations

import csv
import hashlib
import io
import re
import subprocess
import sys
from pathlib import Path
from typing import Any, Iterator

from PIL import Image, ImageCms, ImageOps

from .common import ATLAS, GUIDE, PAGE_PHOTOS, App, Places, Report, plain

LARGE, SMALL = 1200, 600
TOO_SMALL = 800
ENDINGS = (".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff")
HEADINGS = {
    "file": ("file", "ছবির ফাইল"),
    "by": ("photographer", "কার তোলা"),
    "terms": ("licence", "license", "ব্যবহারের শর্ত"),
    "people": ("people agreed", "ছবির মানুষের অনুমতি"),
}
MIST = Path(__file__).resolve().parent.parent / "mist.py"
Image.MAX_IMAGE_PIXELS = 200_000_000


def fit(size: tuple[int, int], box: int) -> tuple[int, int]:
    k = min(1, box / max(size))
    return max(1, round(size[0] * k)), max(1, round(size[1] * k))


def photos_in(value: Any) -> Iterator[dict]:
    """Every photo of a guide or the atlas, however deep it stands."""
    if isinstance(value, dict):
        if "src" in value and "credit" in value:
            yield value
        value = list(value.values())
    if isinstance(value, list):
        for x in value:
            yield from photos_in(x)


class Photos:
    def __init__(self, app: App, folder: Path, places: Places, report: Report) -> None:
        self.app, self.folder, self.report = app, folder, report
        self.known = {
            p["src"]: p
            for part in (app.read(ATLAS), app.read(PAGE_PHOTOS, {}), *(app.read(GUIDE.format(d["id"]), {}) for d in places.districts))
            for p in photos_in(part)
        }
        self.credits = self._credits()
        self.files = {
            (f.parent.name.lower(), plain(f.name)): f
            for f in (sorted(folder.rglob("*")) if folder.exists() else [])
            if f.suffix.lower() in ENDINGS
        }
        self.used: set[Path] = set()
        self._jobs: dict[str, tuple[Path, bool]] = {}

    def find(self, folder: str, start: str, name: str, where: str, hero: bool = False) -> dict | None:
        """The photo for the app's file, or None with the reason in the report. `folder`: the name of
        the district's folder; `start`: what the app's own name for the photo begins with."""
        if "/photos/" + name in self.known:
            return self.known["/photos/" + name]
        place = f"intake/photos/{folder}/"
        file = self.files.get((folder, plain(name))) or next(
            (f for (d, n), f in self.files.items() if d == folder and n == plain(name + f.suffix)), None
        )
        if not file:
            # The originals are not in the repo: on another computer the app's own copy still counts.
            made = re.compile(re.escape(f"/photos/{start}-{_words(name)}-") + "[0-9a-f]{6}")
            for src, photo in self.known.items():
                if made.fullmatch(src):
                    return photo
            if re.search(r"\.hei[cf]$", name, re.I):
                self.report.wrong(where, f'photo "{name}": the iPhone format can\'t be read. Ask for it as JPG')
            else:
                self.report.wrong(where, f'photo "{name}" is not in {place}')
            return None
        self.used.add(file)
        return self._take(file, folder, start, where, hero)

    def _take(self, file: Path, folder: str, start: str, where: str, hero: bool) -> dict | None:
        credit = self.credits.get(plain(f"{folder}/{file.name}"))
        if not credit or not credit["by"]:
            self.report.wrong(where, f'photo "{file.name}" has no credit. Add a line for {folder}/{file.name} to intake/photos/credits.csv')
            return None
        if plain(credit["people"]) in ("না", "no"):
            self.report.wrong(where, f'photo "{file.name}": the people in it have not agreed, so it stays out')
            return None
        try:
            with Image.open(file) as im:
                size = im.size[::-1] if im.getexif().get(274, 1) > 4 else im.size
        except (OSError, Image.DecompressionBombError):
            self.report.wrong(where, f'photo "{file.name}" can\'t be opened. Ask for the original file')
            return None
        if max(size) < TOO_SMALL:
            self.report.wrong(where, f'photo "{file.name}" is too small: {size[0]} x {size[1]}. Ask for the original, {LARGE} on the long side')
            return None
        if max(size) < LARGE:
            self.report.see(where, f'photo "{file.name}" is {size[0]} x {size[1]}; below {LARGE} on the long side it looks soft')
        # A new picture gets a new name, so no phone goes on showing the old one from its store.
        code = hashlib.sha256(file.read_bytes()).hexdigest()[:6]
        name = f"{start}-{_words(file.name)}-{code}"
        self._jobs[name] = (file, hero or self._jobs.get(name, (file, False))[1])
        width, height = fit(size, LARGE)
        text = ", ".join(x for x in (credit["by"], credit["terms"]) if x)
        if len(text) > 120:
            self.report.see(where, f'the credit of "{file.name}" has {len(text)} characters; it was cut at 120')
        photo = {"src": f"/photos/{name}", "width": width, "height": height, "credit": text[:120], "sample": False}
        self.known[photo["src"]] = photo
        return photo

    def named(self, folder: str, ids: set[str], large: frozenset[str] = frozenset()) -> dict[str, dict]:
        """Photos whose file name says where they belong: photos/landscapes/coast.jpg."""
        out = {}
        for (d, _), file in self.files.items():
            if d != folder:
                continue
            self.used.add(file)
            if file.stem not in ids:
                self.report.wrong(f"photos/{folder}", f'no photo place "{file.stem}". There are: {", ".join(sorted(ids)) or "none yet"}')
                continue
            photo = self._take(file, folder, folder[:4], f"photos/{folder}", file.stem in large)
            if photo:
                out[file.stem] = photo
        return out

    def left_over(self) -> None:
        for file in sorted(set(self.files.values()) - self.used):
            self.report.see(f"photos/{file.parent.name}/{file.name}", "no row names this photo, so it isn't used")

    def unnamed(self) -> list[str]:
        """Photos in the app that no page names any more, for somebody to delete."""
        texts = [self.app.text(n) or "" for n in (ATLAS, PAGE_PHOTOS, "src/lib/home-photo.ts", "index.html")]
        guides = (self.app.root / GUIDE).parent
        texts += [self.app.text(str(GUIDE.format(g.stem))) or "" for g in guides.glob("*.json")]
        all_text = "\n".join(texts)
        names = {re.sub("(-600|-mist|-soft)?.webp$", "", f.name) for f in (self.app.root / "public/photos").glob("*.webp")}
        used = lambda n: re.search(rf"/photos/{re.escape(n)}(-600|-mist|-soft)?['\".]", all_text)
        return sorted(n for n in names if not used(n))

    def convert(self) -> int:
        """Makes the pictures that aren't there yet. Returns how many."""
        out = self.app.root / "public/photos"
        todo = {n: j for n, j in self._jobs.items() if not (out / f"{n}-600.webp").exists() or (j[1] and not (out / f"{n}-mist.webp").exists())}
        if self.app.dry or not todo:
            return len(todo)
        out.mkdir(parents=True, exist_ok=True)
        for name, (file, _) in todo.items():
            with Image.open(file) as im:
                turned = im.getexif().get(274, 1) > 4
                size = im.size[::-1] if turned else im.size
                im.draft("RGB", (LARGE * 2, LARGE * 2))
                photo = _srgb(ImageOps.exif_transpose(im))
            for end, box, quality in (("", LARGE, 76), ("-600", SMALL, 72)):
                small = photo.resize(fit(size, box), Image.LANCZOS)
                small.save(out / f"{name}{end}.webp", quality=quality, method=6)
        heroes = [n for n, (_, hero) in todo.items() if hero]
        if heroes:
            subprocess.run([sys.executable, str(MIST), *heroes], cwd=self.app.root, check=True, stdout=subprocess.DEVNULL)
        return len(todo)

    def _credits(self) -> dict[str, dict[str, str]]:
        path = self.folder / "credits.csv"
        if not path.exists():
            return {}
        raw = path.read_bytes()
        try:
            text = raw.decode("utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig")
        except UnicodeDecodeError:
            text = raw.decode("cp1252", "replace")
        if "???" in text:
            self.report.wrong("credits.csv", 'the Bangla letters were lost when it was saved. In Excel choose "CSV UTF-8"')
        first = text.split("\n", 1)[0]
        rows = csv.reader(io.StringIO(text), delimiter=max(",;\t", key=first.count))
        heads = [plain(h) for h in next(rows, [])]
        at = {k: next((heads.index(plain(n)) for n in names if plain(n) in heads), None) for k, names in HEADINGS.items()}
        if at["file"] is None or at["by"] is None:
            self.report.wrong("credits.csv", "the first line must name the columns: file, photographer, licence, people agreed")
            return {}
        out = {}
        for row in rows:
            cell = {k: row[i].strip() if i is not None and i < len(row) else "" for k, i in at.items()}
            if cell["file"]:
                out[plain(cell["file"].replace("\\", "/").removeprefix("photos/"))] = cell
        return out


def _words(name: str) -> str:
    """The file's name as part of an address: Latin letters only, a short code for a Bangla name."""
    stem = re.sub(r"\.\w{3,4}$", "", name).lower()
    return re.sub("[^a-z0-9]+", "-", stem).strip("-")[:24] or "x" + hashlib.sha256(plain(stem).encode()).hexdigest()[:6]


def _srgb(im: Image.Image) -> Image.Image:
    """Phones and studio cameras use wider colours; without this they come out dull."""
    profile = im.info.get("icc_profile")
    if profile:
        try:
            wide = ImageCms.ImageCmsProfile(io.BytesIO(profile))
            return ImageCms.profileToProfile(im, wide, ImageCms.createProfile("sRGB"), outputMode="RGB")
        except (ImageCms.PyCMSError, OSError):
            pass
    return im.convert("RGB")
