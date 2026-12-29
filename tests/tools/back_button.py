"""Opens a centre's card on a journey and on the map and checks that Back and the close button put it away.

  python tests/tools/back_button.py [--base http://127.0.0.1:8097]

Needs Python with Playwright and an installed Chrome, and a demo build that is being served:
`pnpm build:demo`, then `node mocks/serve.mjs --app dist/web --port 8097`. Takes about half a minute.
Prints one line per check and exits with 1 if anything failed.
"""

import sys

from playwright.sync_api import Page, sync_playwright

sys.stdout.reconfigure(encoding="utf-8")
BASE = sys.argv[sys.argv.index("--base") + 1] if "--base" in sys.argv else "http://127.0.0.1:8097"
CLOSE = 'main button[aria-label="বাছাই তুলে দিন"]'
ROW = "main button[aria-pressed]:has(span[lang=en])"
bad = 0


def check(name: str, ok: bool, seen: object = "") -> None:
    global bad
    bad += not ok
    print("ok  " if ok else "FAIL", name, "" if ok else seen)


def card(g: Page) -> bool:
    return g.locator(CLOSE).count() > 0


def path(g: Page) -> str:
    return g.evaluate("location.pathname")


def journey(g: Page) -> None:
    g.evaluate("history.pushState(null,'','/route/dhaka/tangail');dispatchEvent(new PopStateEvent('popstate'))")
    g.wait_for_selector(ROW, state="attached", timeout=20000)
    g.wait_for_timeout(4500)
    g.locator(ROW).nth(3).scroll_into_view_if_needed(timeout=5000)
    g.wait_for_timeout(300)
    at = round(g.evaluate("scrollY"))
    g.locator(ROW).nth(3).click()
    g.wait_for_timeout(1100)
    check("journey: a row opens the card", card(g))
    g.go_back()
    g.wait_for_timeout(900)
    now = round(g.evaluate("scrollY"))
    check("journey: Back closes it", not card(g) and path(g) == "/route/dhaka/tangail", path(g))
    check("journey: Back returns to the same place in the list", abs(now - at) < 4, f"{at} -> {now}")
    g.locator(ROW).nth(4).click()
    g.wait_for_timeout(1000)
    g.locator(CLOSE).first.click()
    g.wait_for_timeout(900)
    check("journey: the close button does the same", not card(g) and path(g) == "/route/dhaka/tangail", path(g))
    g.locator(ROW).nth(5).click()
    g.wait_for_timeout(1000)
    g.locator('main a[href^="/o/"]').first.click()
    g.wait_for_timeout(1300)
    check("journey: the card leads to the centre's page", path(g).startswith("/o/"), path(g))
    g.go_back()
    g.wait_for_timeout(1300)
    check("journey: Back from that page finds the card open", card(g))


def country(g: Page) -> None:
    g.locator('nav a[href*="/map"]').first.click()
    g.wait_for_timeout(1800)
    g.touchscreen.tap(190, 250)
    g.wait_for_timeout(1300)
    check("map: a tap opens the card", card(g))
    g.touchscreen.tap(150, 300)
    g.wait_for_timeout(1300)
    g.go_back()
    g.wait_for_timeout(1000)
    check("map: one Back closes it, also after a second tap", not card(g) and path(g) == "/map", path(g))
    g.go_back()
    g.wait_for_timeout(1000)
    check("map: the next Back returns to home", path(g) == "/", path(g))


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    for part in (country, journey):
        c = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        g = c.new_page()
        g.on("pageerror", lambda e: check("no script error", False, str(e)[:300]))
        g.goto(BASE + "/?as=staff", wait_until="commit")
        g.wait_for_selector("main h2", state="attached", timeout=20000)
        g.wait_for_timeout(800)
        part(g)
        c.close()
    b.close()
sys.exit(1 if bad else 0)
