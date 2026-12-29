"""The app's one font, public/fonts/anek-bangla.woff2, from the unmodified source in fonts/source/.

  python data-pipeline/fonts/build.py [out.woff2]      about half a minute; needs fontTools and brotli

Keeps the characters the present file has and everything Bangla needs to join its letters. The app uses the
weights 400 and 600 only, at widths from 80 to 100 %. The source has a corner of its own at weight 500; the
file is built from the four corners that are used instead, which leaves three sets of shifts per letter
where there were five: 247 KB instead of 330, and the same picture at 400 and 600. A weight in between
would look a little different from the source, so don't use one."""

import io
import sys
from pathlib import Path

from fontTools import subset
from fontTools.designspaceLib import AxisDescriptor, DesignSpaceDocument, SourceDescriptor
from fontTools.ttLib import TTFont
from fontTools.varLib import build, instancer

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "data-pipeline/fonts/source/AnekBangla[wdth,wght].ttf"
APP = ROOT / "public/fonts/anek-bangla.woff2"
FEATURES = "abvm abvs akhn blwf blwm blws ccmp cjct dist half haln init kern liga locl mark mkmk nukt pres pstf psts rphf tnum vatu"


def letters() -> bytes:
    font = TTFont(SOURCE)
    options = subset.Options(layout_features=FEATURES.split(), name_IDs=[1, 2], notdef_outline=True, hinting=False, glyph_names=True)
    small = subset.Subsetter(options)
    small.populate(unicodes=sorted(TTFont(APP).getBestCmap()))
    small.subset(font)
    out = io.BytesIO()
    font.save(out)
    return out.getvalue()


def main() -> None:
    raw = letters()
    design = DesignSpaceDocument()
    for tag, name, low, usual, high in (("wght", "Weight", 400, 400, 600), ("wdth", "Width", 80, 100, 100)):
        axis = AxisDescriptor()
        axis.tag, axis.name, axis.minimum, axis.default, axis.maximum = tag, name, low, usual, high
        design.addAxis(axis)
    for weight in (400, 600):
        for width in (100, 80):
            corner = io.BytesIO()
            instancer.instantiateVariableFont(TTFont(io.BytesIO(raw)), {"wght": weight, "wdth": width}).save(corner)
            source = SourceDescriptor()
            source.font, source.location = TTFont(corner), {"Weight": weight, "Width": width}
            source.familyName, source.name = "Anek Bangla", f"{weight}-{width}"
            design.addSource(source)
    font, _, _ = build(design)
    if "STAT" in font:
        del font["STAT"]
    font["post"].formatType = 3.0
    font.flavor = "woff2"
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else APP
    font.save(out)
    print(f"{out.name}: {out.stat().st_size / 1000:.0f} KB")


if __name__ == "__main__":
    main()
