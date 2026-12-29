"""Prepares a hero photo, so that nothing has to be blurred or worked out on the phone.
<name>-mist.webp: clear over the upper part, then blurred, then its own reflection: the ground under
  the first see-through cards. It is DEEP times as high as the photo (Stage.module.css).
<name>-soft.webp: all of it blurred, the ground under the column of cards on a computer.
src/lib/photo-light.json: the two colours that shine behind the cards.
Run it for every new hero photo: python scripts/mist.py hero_82 hero_93"""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

DEEP = 1.6
LIGHTS = Path("src/lib/photo-light.json")


def smooth(t: float) -> float:
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


def ramp(size: tuple[int, int], at) -> Image.Image:
    """A mask that changes from top to bottom only."""
    column = Image.new("L", (1, size[1]))
    column.putdata([round(255 * smooth(at(y / size[1]))) for y in range(size[1])])
    return column.resize(size)


def oklab(rgb: bytes) -> tuple[float, float, float]:
    r, g, b = (c / 255 / 12.92 if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4 for c in rgb)
    m = (
        (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3),
        (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3),
        (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3),
    )
    return (
        0.2104542553 * m[0] + 0.7936177850 * m[1] - 0.0040720468 * m[2],
        1.9779984951 * m[0] - 2.4285922050 * m[1] + 0.4505937099 * m[2],
        0.0259040371 * m[0] + 0.7827717662 * m[1] - 0.8086757660 * m[2],
    )


def rgb_of(light: float, chroma: float, hue: float) -> tuple[int, int, int]:
    a, b = chroma * math.cos(hue), chroma * math.sin(hue)
    m = (
        (light + 0.3963377774 * a + 0.2158037573 * b) ** 3,
        (light - 0.1055613458 * a - 0.0638541728 * b) ** 3,
        (light - 0.0894841775 * a - 1.2914855480 * b) ** 3,
    )
    out = (
        4.0767416621 * m[0] - 3.3077115913 * m[1] + 0.2309699292 * m[2],
        -1.2684380046 * m[0] + 2.6097574011 * m[1] - 0.3413193965 * m[2],
        -0.0041960863 * m[0] - 0.7034186147 * m[1] + 1.7076147010 * m[2],
    )
    return tuple(
        round(255 * min(1, max(0, 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055)))
        for c in out
    )


def lamps(im: Image.Image) -> list[str]:
    """The two strongest colours of the picture, well apart from each other, as bright as a lamp.
    The warmer one comes first."""
    raw = im.resize((48, 36), Image.LANCZOS).tobytes()
    pixels = [oklab(raw[i : i + 3]) for i in range(0, len(raw), 3)]
    # How much of each hue there is, in steps of 10 degrees; grey and dark parts give no light.
    share = [0.0] * 36
    for light, a, b in pixels:
        share[int(math.degrees(math.atan2(b, a)) % 360 // 10)] += (a * a + b * b) * light
    share = [sum(share[(i + k) % 36] * (3 - abs(k)) for k in range(-2, 3)) for i in range(36)]
    apart = lambda i, j: min((i - j) % 36, (j - i) % 36)
    first = max(range(36), key=lambda i: share[i])
    second = max((i for i in range(36) if apart(i, first) >= 7), key=lambda i: share[i])
    out = []
    for peak in sorted((first, second), key=lambda i: apart(i, 6)):  # 60 degrees is orange
        near = [
            (a, b)
            for _, a, b in pixels
            if apart(int(math.degrees(math.atan2(b, a)) % 360 // 10), peak) <= 2
        ]
        # The strongest tenth: the glow of the sun, not the brown of the water under it.
        near = sorted(near, key=lambda c: -math.hypot(*c))[: max(1, len(near) // 10)]
        a, b = (sum(c[k] for c in near) / len(near) for k in (0, 1))
        chroma = min(0.14, max(0.07, math.hypot(a, b)))
        out.append(", ".join(str(c) for c in rgb_of(0.7, chroma, math.atan2(b, a))))
    return out


def held_back(im: Image.Image) -> Image.Image:
    """Bright skies made calmer: small text on the cards has to stay readable on any photo."""
    return im.point([v if v < 120 else round(120 + (v - 120) * 0.4) for v in range(256)] * 3)


def main(names: list[str]) -> None:
    lights = json.loads(LIGHTS.read_text("utf-8")) if LIGHTS.exists() else {}
    for name in names:
        photo = Image.open(f"public/photos/{name}.webp").convert("RGB")
        lights[f"/photos/{name}"] = lamps(photo)
        photo = photo.resize((240, round(240 * photo.height / photo.width)), Image.LANCZOS)
        small = (96, round(96 * photo.height / photo.width))
        held_back(photo.filter(ImageFilter.GaussianBlur(9))).resize(small, Image.LANCZOS).save(
            f"public/photos/{name}-soft.webp", quality=70, method=6
        )

        deep = Image.new("RGB", (240, round(photo.height * DEEP)))
        deep.paste(photo, (0, 0))
        deep.paste(ImageOps.flip(photo), (0, photo.height))
        # The further down, the softer: nothing in the reflection can be made out.
        mist = deep.filter(ImageFilter.GaussianBlur(9))
        mist.paste(deep.filter(ImageFilter.GaussianBlur(26)), (0, 0), ramp(deep.size, lambda y: (y * DEEP - 0.8) / 0.3))
        mist = held_back(mist).resize((96, round(small[1] * DEEP)), Image.LANCZOS).convert("RGBA")
        mist.putalpha(ramp(mist.size, lambda y: (y * DEEP - 0.70) / 0.14))
        mist.save(f"public/photos/{name}-mist.webp", quality=70, method=6)
        print(name, lights[f"/photos/{name}"], Path(f"public/photos/{name}-mist.webp").stat().st_size, "bytes")
    rows = ",\n".join(f"  {json.dumps(name)}: {json.dumps(pair)}" for name, pair in sorted(lights.items()))
    LIGHTS.write_text(f"{{\n{rows}\n}}\n", "utf-8", newline="\n")


main(sys.argv[1:])
