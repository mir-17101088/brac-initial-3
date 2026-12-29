"""Opens all 64 districts with their lists of centres, all 595 upazilas and 100 centres, then walks district, upazila, centre, way there and back.

  python tests/tools/every_place.py [--base http://127.0.0.1:8105] [--seed 1] [--only walk]

Needs Python with Playwright, an installed Chrome, and a demo build that is being served:
`pnpm build:demo`, then `node mocks/serve.mjs --app dist/web --port 8105`. Takes about a minute.
One browser page goes from address to address inside the app. For every page it compares the title and
the number of centres with the fixtures and looks for errors, sideways scrolling and half-filled text.
Prints what is wrong and exits with 1 if anything is.
"""

import json
import random
import sys
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

sys.stdout.reconfigure(encoding="utf-8")
ARGS = dict(zip(sys.argv[1::2], sys.argv[2::2]))
BASE = ARGS.get("--base", "http://127.0.0.1:8105")
FIXTURES = Path(__file__).parents[2] / "mocks" / "fixtures"
bad: list[str] = []


def read(name: str):
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def bn(n: int) -> str:
    """4057 -> "৪,০৫৭"."""
    return f"{n:,}".translate(str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯"))


def addresses(seed: int) -> list[dict]:
    """Every address with the title it must show and, where there is one, its number of centres."""
    atlas, areas = read("atlas/atlas.json"), read("admin-areas.json")
    centres, of = read("atlas/service-points.json"), read("atlas/centre-upazilas.json")
    slug = {d["id"]: d["slug"] for d in atlas["districts"]}
    out = [{"path": f"/d/{d['slug']}", "title": d["name"], "count": bn(d["point_total"])} for d in atlas["districts"]]
    for d in atlas["districts"]:
        out.append(
            {
                "path": f"/d/{d['slug']}/offices",
                "title": d["name"],
                "count": bn(d["point_total"]),
                "rows": min(d["point_total"], 20),
            }
        )
    for u in areas["upazilas"]:
        n = len(of.get(u["id"], []))
        out.append(
            {
                "path": f"/d/{slug[u['district_id']]}/u/{u['slug']}",
                "title": u["name"]["bn"] or u["name"]["en"],
                "count": bn(n),
                "rows": min(n, 20),
            }
        )
    for c in random.Random(seed).sample(centres, 100):
        out.append({"path": f"/o/{c['id']}", "title": c["name"]})
    return out


# Runs in the page: goes to each address, waits until its title stands and nothing is loading any more.
VISIT = """async (list) => {
  const frame = () => new Promise((r) => setTimeout(r, 16));
  const wrong = [];
  for (const { path, title, count, rows } of list) {
    history.pushState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate', { state: null }));
    const main = document.querySelector('main');
    const squeeze = (s) => (s ?? '').replace(/\\s+/g, ' ').trim();
    const state = () => {
      const h1 = squeeze(main.querySelector('h1')?.textContent);
      if (!h1.startsWith(squeeze(title))) return `title is "${h1}"`;
      if (/খুলছে|লেখা আসছে/.test(main.innerText)) return 'still loading';
      const n = main.querySelector('.count .num')?.textContent.trim();
      if (count !== undefined && n !== count) return `count is "${n}", not ${count}`;
      const links = main.querySelectorAll('section:not([aria-labelledby=near]) a[href^="/o/"]').length;
      if (rows !== undefined && links !== rows) return `${links} centres listed, not ${rows}`;
      if (path.startsWith('/d/') && !main.querySelector('a[href*="/u/"]')) return 'no upazila linked';
      return '';
    };
    const start = performance.now();
    let now = state();
    while (now && performance.now() - start < 6000) { await frame(); now = state(); }
    if (now) wrong.push(`${path}: ${now}`);
    const text = main.innerText;
    const half = text.match(/undefined|\\bnull\\b|NaN|\\[object/);
    if (half) wrong.push(`${path}: "${half[0]}" in the text`);
    if (text.length < 60) wrong.push(`${path}: almost empty`);
    const over = document.documentElement.scrollWidth - innerWidth;
    if (over > 0) wrong.push(`${path}: ${over} px too wide`);
  }
  return wrong;
}"""


def open_all(g: Page, seed: int) -> None:
    todo = addresses(seed)
    g.goto(BASE + todo[0]["path"])
    g.wait_for_selector("main h1", timeout=30000)
    for i in range(0, len(todo), 40):
        part = todo[i : i + 40]
        try:
            bad.extend(g.evaluate(VISIT, part))
        except Exception as e:  # the page broke down: say where, go on with the next ones
            bad.append(f"{part[0]['path']} and the next 39: {str(e)[:200]}")
            g.goto(BASE + "/map")
    print(f"opened {len(todo)} pages")


def walk(g: Page) -> None:
    """The five steps with real taps, then back with the browser's own button."""
    here = lambda: g.evaluate("location.pathname")  # noqa: E731
    title = lambda: " ".join(g.locator("main h1").first.inner_text().split())  # noqa: E731

    def check(name: str, ok: bool, seen: object = "") -> None:
        print("ok  " if ok else "FAIL", name, "" if ok else seen)
        if not ok:
            bad.append(f"walk: {name}: {seen}")

    g.goto(BASE + "/d/rajbari")
    row = g.locator('main a[href^="/d/rajbari/u/"]').nth(1)
    row.scroll_into_view_if_needed(timeout=20000)
    g.wait_for_timeout(500)
    down = round(g.evaluate("scrollY"))
    row.click()
    g.wait_for_selector('main a[href^="/o/"]', timeout=10000)
    upazila, name = here(), title()
    check("district leads to an upazila", "/u/" in upazila and down > 0, upazila)
    g.locator('main a[href^="/o/"]').first.click()
    g.wait_for_selector('main h1 [lang="en"]', timeout=10000)
    office = here()
    check("upazila leads to a centre", office.startswith("/o/"), office)
    way = g.locator('main a[href^="/route/"]').first
    check("the way there is on the first screen", way.bounding_box()["y"] < 560, way.bounding_box())
    way.click()
    g.wait_for_function("/কিমি/.test(document.querySelector('main').innerText)", timeout=20000)
    check("centre leads to a journey", here().endswith(office.replace("/o/", "/o-")), here())
    for step, path in (("the centre", office), ("the upazila", upazila), ("the district", "/d/rajbari")):
        g.go_back()
        g.wait_for_timeout(1200)
        check(f"Back returns to {step}", here() == path, here())
    check("Back finds the place on the district page", abs(g.evaluate("scrollY") - down) < 8, f"{down} -> {g.evaluate('scrollY')}")
    g.go_forward()
    g.wait_for_timeout(1000)
    check("Forward opens the upazila again", title() == name, title())


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    phone = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, reduced_motion="reduce")
    page = phone.new_page()
    page.on("pageerror", lambda e: bad.append(f"{page.url}: {str(e)[:200]}"))
    page.on("console", lambda m: bad.append(f"{page.url}: {m.text[:200]}") if m.type == "error" else None)
    if ARGS.get("--only") != "walk":
        open_all(page, int(ARGS.get("--seed", "1")))
    walk(page)
    browser.close()

for line in bad[:60]:
    print("BAD ", line)
print(f"{len(bad)} problems" if bad else "nothing wrong")
sys.exit(1 if bad else 0)
