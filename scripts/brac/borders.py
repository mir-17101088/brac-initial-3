"""Which district and upazila a pin lies in, by the outlines the app itself draws (55 m exact)."""

from __future__ import annotations

import math
import re
from functools import cached_property

from .common import App

Ring = list[tuple[float, float]]
MAP = "mocks/fixtures/geo/districts/{}.json"
NATIONAL_MAP = "data-pipeline/out/geo/national.json"
EARTH = 40075.017


def project(lat: float, lon: float, p: dict) -> tuple[float, float]:
    s = math.sin(math.radians(lat))
    return (lon + 180) / 360 * p["k"] + p["tx"], (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * p["k"] + p["ty"]


def rings(path: str) -> list[Ring]:
    """The corners of an SVG path made of straight lines."""
    out: list[Ring] = []
    x = y = 0.0
    for step, numbers in re.findall(r"([MmLlHhVvZz])([^MmLlHhVvZz]*)", path):
        n = [float(v) for v in re.findall(r"-?\d*\.?\d+", numbers)]
        if step in "Zz":
            x, y = out[-1][0]
            continue
        pairs = [(v, None) for v in n] if step in "Hh" else [(None, v) for v in n] if step in "Vv" else list(zip(n[::2], n[1::2]))
        for i, (a, b) in enumerate(pairs):
            near = step.islower()
            x = x if a is None else x + a if near else a
            y = y if b is None else y + b if near else b
            if step in "Mm" and i == 0:
                out.append([])
            out[-1].append((x, y))
    return out


def inside(shape: list[Ring], x: float, y: float) -> bool:
    odd = False
    for ring in shape:
        for (ax, ay), (bx, by) in zip(ring, [ring[-1], *ring]):
            if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
                odd = not odd
    return odd


def gap(shape: list[Ring], x: float, y: float) -> float:
    best = math.inf
    for ring in shape:
        for (ax, ay), (bx, by) in zip(ring, [ring[-1], *ring]):
            dx, dy = bx - ax, by - ay
            length = dx * dx + dy * dy
            k = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / length)) if length else 0
            best = min(best, math.hypot(x - ax - k * dx, y - ay - k * dy))
    return best


class Area:
    def __init__(self, district: dict) -> None:
        self.projection = district["projection"]
        self.shape = rings(district["outline"])
        self.upazilas = {u["id"]: rings(u["d"]) for u in district["upazilas"]}
        flat = [p for ring in self.shape for p in ring]
        self.box = [f(p[i] for p in flat) for f in (min, max) for i in (0, 1)]

    def holds(self, lat: float, lon: float) -> bool:
        x, y = project(lat, lon, self.projection)
        left, top, right, bottom = self.box
        return left <= x <= right and top <= y <= bottom and inside(self.shape, x, y)

    def near(self, lat: float, lon: float, reach: float) -> bool:
        x, y = project(lat, lon, self.projection)
        left, top, right, bottom = self.box
        by = reach * self.projection["k"] / EARTH / math.cos(math.radians(lat))
        return left - by <= x <= right + by and top - by <= y <= bottom + by

    def distance(self, lat: float, lon: float) -> float:
        """Kilometres to the border; 0 inside."""
        if self.holds(lat, lon):
            return 0
        unit = EARTH / self.projection["k"] * math.cos(math.radians(lat))
        return gap(self.shape, *project(lat, lon, self.projection)) * unit


class Borders:
    def __init__(self, app: App) -> None:
        self.app = app
        self.ids = [d["id"] for d in app.read(NATIONAL_MAP)["districts"]]
        self.national = app.read(NATIONAL_MAP)["projection"]

    @cached_property
    def areas(self) -> dict[str, Area]:
        return {i: Area(self.app.read(MAP.format(i))) for i in self.ids}

    def district(self, lat: float, lon: float, reach: float = 2) -> str | None:
        """On a beach, or in the hair's breadth between two outlines, the nearest within `reach` km."""
        for i, area in self.areas.items():
            if area.holds(lat, lon):
                return i
        near = {i: a.distance(lat, lon) for i, a in self.areas.items() if a.near(lat, lon, reach)}
        best = min(near, key=near.__getitem__, default=None)
        return best if best and near[best] <= reach else None

    def upazila(self, district: str, lat: float, lon: float) -> str | None:
        area = self.areas[district]
        x, y = project(lat, lon, area.projection)
        return next((i for i, shape in area.upazilas.items() if inside(shape, x, y)), None)

    def on_map(self, lat: float, lon: float) -> tuple[float, float]:
        x, y = project(lat, lon, self.national)
        return round(x, 1), round(y, 1)


def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Straight line between two (lat, lon)."""
    (la, lo), (mb, mo) = ((math.radians(v) for v in p) for p in (a, b))
    h = math.sin((mb - la) / 2) ** 2 + math.cos(la) * math.cos(mb) * math.sin((mo - lo) / 2) ** 2
    return EARTH / math.pi * math.asin(math.sqrt(h))
