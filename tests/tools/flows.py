"""Walks through the app in Chrome the way a colleague would, then opens all 64 district pages.

  python tests/tools/flows.py [--base http://localhost:5199] [flows|pages]

Needs Python with Playwright and an installed Chrome. The app must be running with demo data
(`pnpm demo`, or `VITE_API_MODE=mock VITE_AUTH_ADAPTER=mock pnpm dev --port 5199`). The user's own
demo state (today's game, visits, corrections) is cleared before and after a run.
Prints one line per check and exits with 1 if anything failed.
"""

import json
import re
import sys
import time
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[2]
ATLAS = json.loads((ROOT / "mocks/fixtures/atlas/atlas.json").read_text("utf-8"))
CLUES = json.loads((ROOT / "mocks/fixtures/atlas/clues.json").read_text("utf-8"))
NAME = {d["id"]: d["name"] for d in ATLAS["districts"]}

args = sys.argv[1:]
BASE = args[args.index("--base") + 1] if "--base" in args else "http://localhost:5199"
WHAT = next((a for a in args if a in ("flows", "pages")), "all")

failures: list[str] = []
errors: list[str] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    print(("  ok    " if ok else "  FAIL  ") + name + (f"  ({detail})" if detail and not ok else ""), flush=True)
    if not ok:
        failures.append(name)


def has(page: Page, text: str, timeout: int = 8000) -> bool:
    try:
        page.get_by_text(text, exact=False).first.wait_for(state="visible", timeout=timeout)
        return True
    except Exception:
        return False


def open_page(page: Page, path: str) -> None:
    page.goto(BASE + path, wait_until="commit", timeout=90000)
    page.wait_for_selector("main h1, main input", state="attached", timeout=90000)


def click(page: Page, text: str) -> None:
    page.get_by_text(text, exact=False).first.click(timeout=10000)


def reset(page: Page) -> None:
    """Forget the demo user's own state, in this browser and in the demo server."""
    page.evaluate("localStorage.clear()")
    try:
        page.request.post(BASE + "/__mock/reset", timeout=3000)
    except Exception:
        pass  # the in-browser mock has no such address


def answer_today() -> str:
    """The district of today's round, by the same rule as mocks/handlers/atlas.ts."""
    day = int((time.time() + 6 * 3600) // 86400)
    return CLUES[day % len(CLUES)]["district_id"]


def type_answer(page: Page, name: str) -> None:
    click(page, "নাম লিখুন")
    page.keyboard.type(name[:4])
    page.locator("main li button", has_text=name).first.click(timeout=8000)
    click(page, "এটাই উত্তর")


def flows(page: Page) -> None:
    print("flows")
    open_page(page, "/")
    reset(page)
    open_page(page, "/")
    check("home shows today's clue", has(page, "আজকের জেলা কোনটি?") and has(page, "মানচিত্রে উত্তর দিন"))

    # The daily game: one wrong answer, then the right one.
    right = answer_today()
    click(page, "মানচিত্রে উত্তর দিন")
    page.wait_for_url("**/play/today")
    wrong = "44" if right != "44" else "55"
    type_answer(page, NAME[wrong])
    check("a wrong answer is explained and opens clue 2", has(page, f"{NAME[wrong]} নয়") and has(page, "২ নম্বর সূত্র"))
    type_answer(page, NAME[right])
    check("the right answer wins 4 points", has(page, f"ঠিক ধরেছেন, {NAME[right]}!") and has(page, "৪ পয়েন্ট যোগ হলো"))
    click(page, "এই সপ্তাহের তালিকা")
    check("the weekly list has my row", has(page, "আপনি") and has(page, "উঠবেন"))
    page.go_back()
    check("Back returns to the result", has(page, "ঠিক ধরেছেন"))

    # A practice round, given up.
    click(page, "অনুশীলন করুন")
    check("practice starts and says it doesn't score", has(page, "অনুশীলন, পয়েন্ট যোগ হয় না"))
    for n in range(4):
        page.wait_for_timeout(500)
        click(page, "আরেকটি সূত্র")
    check("clue 5 is the outline", has(page, "জেলাটির আকার এমন।"))
    click(page, "উত্তর দেখুন")
    check("a missed round shows the answer", has(page, "এবার হলো না"))

    # A visit.
    open_page(page, "/d/bogura" if any(d["slug"] == "bogura" for d in ATLAS["districts"]) else "/d/pabna")
    page.get_by_role("button", name="গিয়েছি").first.click()
    check("marking a visit says so", has(page, "সিল জমা হলো"))
    # On phones the album is in the header of the main screens, with the number on it.
    page.locator("nav[aria-label='মূল পাতা'] a", has_text="হোম").click()
    page.get_by_role("link", name="আমার দেখা, ৭টি জেলা").click()
    check("the album counts it", has(page, "আরও ৫৭টি বাকি"))
    page.reload(wait_until="commit")
    check("the visit survives a reload", has(page, "আরও ৫৭টি বাকি", 60000))

    # Three ways to travel.
    for mode, path in (("road", "/route/rajbari/coxs-bazar"), ("rail", "/route/dhaka/rajshahi/rail"), ("river", "/route/dhaka/barishal/river")):
        open_page(page, path)
        check(f"a journey by {mode} has km, hours and offices", has(page, "ঘণ্টা", 40000) and has(page, "এই পথে") and has(page, "গুগল ম্যাপে খুলুন"))
    open_page(page, "/route/dhaka/rangpur/river")
    check("no launch: says where there is one, offers the road", has(page, "লঞ্চের পথ পাওয়া যায়নি", 40000) and has(page, "সড়কপথে দেখুন"))
    click(page, "সড়কপথে দেখুন")
    check("the road instead works", has(page, "গুগল ম্যাপে খুলুন", 20000))
    link = page.get_by_text("গুগল ম্যাপে খুলুন").first.locator("xpath=ancestor::a").get_attribute("href") or ""
    check("the Google Maps link has both ends", bool(re.search(r"origin=2\d\.\d+%2C\d+\.\d+&destination=2\d\.\d+%2C\d+\.\d+", link)), link)

    # Picking the end of a trip by hand, then Back.
    open_page(page, "/route")
    has(page, "কোথায় যাবেন", 20000)
    click(page, "কোথায় যাবেন")
    page.wait_for_selector("main input")
    page.keyboard.type("sylhet")
    page.locator("main li button", has_text="সিলেট").first.click(timeout=8000)
    check("a typed place starts the journey", has(page, "এই পথে", 30000))

    # Search in both languages, and Back with the text kept.
    open_page(page, "/find")
    page.wait_for_selector("main input")
    page.locator("main input").first.fill("কুড়ি")
    check("search in Bangla", has(page, "কুড়িগ্রাম"))
    page.locator("main input").first.fill("rajbari sadar")
    check("search an office in English", has(page, "Rajbari Sadar"))
    page.locator("main li a").first.click()
    page.wait_for_url(re.compile(r"/(o|d)/"))
    page.go_back()
    page.wait_for_selector("main input")
    check("Back keeps the search text", page.locator("main input").first.input_value() == "rajbari sadar")

    # A correction.
    open_page(page, "/contribute/pabna")
    page.locator("#text").wait_for(timeout=20000)
    click(page, "জমা দিন")
    check("an empty correction is refused kindly", has(page, "কী জানাতে চান, লিখুন।"))
    page.locator("#text").fill("পরীক্ষার লেখা")
    click(page, "জমা দিন")
    check("a correction is sent and listed", has(page, "জমা হয়েছে, ধন্যবাদ") and has(page, "যাচাইয়ের অপেক্ষায়"))

    # Theme.
    open_page(page, "/")
    page.get_by_role("button", name="দিনের রঙে দেখুন").click(timeout=20000)
    page.reload(wait_until="commit")
    page.wait_for_selector("main h1", timeout=60000)
    check("the light theme survives a reload", page.evaluate("document.documentElement.getAttribute('data-theme')") == "light")
    reset(page)


BAD_TEXT = re.compile(r"\b(null|undefined|NaN|Infinity)\b|\[object")


def pages(page: Page) -> None:
    print("64 district pages at 390px")
    open_page(page, "/")
    page.wait_for_timeout(1500)
    for d in ATLAS["districts"]:
        before = len(errors)
        # Move inside the app, as people do; a full load each time would test the loader 64 times.
        page.evaluate("(to) => { history.pushState({ idx: 1 }, '', to); dispatchEvent(new PopStateEvent('popstate', { state: { idx: 1 } })); }", f"/d/{d['slug']}")
        try:
            page.wait_for_function("(n) => document.querySelector('main h1')?.textContent === n", arg=d["name"], timeout=15000)
        except Exception:
            check(d["slug"], False, "the page did not open")
            continue
        page.wait_for_timeout(700)
        text = page.inner_text("main")
        wide = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        bad = BAD_TEXT.search(text)
        said = []
        if bad:
            said.append(f"text holds {bad.group(0)}")
        if wide > 0:
            said.append(f"{wide}px too wide")
        if len(errors) > before:
            said.append(errors[-1][:160])
        if said:
            check(d["slug"], False, "; ".join(said))
    print(f"  {64 - sum(1 for f in failures if f in {d['slug'] for d in ATLAS['districts']})} of 64 clean")


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    context = browser.new_context(viewport={"width": 390, "height": 844}, locale="bn-BD")
    context.set_default_timeout(20000)
    tab = context.new_page()
    tab.on("pageerror", lambda e: errors.append(str(e)))
    tab.on("console", lambda m: errors.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
    tab.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    started = time.time()
    try:
        if WHAT in ("flows", "all"):
            flows(tab)
            check("no script errors in the flows", not errors, " | ".join(errors[:3])[:400])
            print(f"  {time.time() - started:.0f}s")
        if WHAT in ("pages", "all"):
            started = time.time()
            pages(tab)
            print(f"  {time.time() - started:.0f}s")
    finally:
        browser.close()

print("all good" if not failures else f"{len(failures)} failed: " + ", ".join(failures))
sys.exit(1 if failures else 0)
