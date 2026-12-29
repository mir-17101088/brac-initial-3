"""Shows in Chrome that the app works on a bad line and without one, and that a new version arrives.

  python tests/tools/offline.py [real|demo] [--build] [--shots FOLDER] [--measure FOLDER]

`real` asks the sample API over the network (mocks/serve.mjs), `demo` is the build for Vercel, which
answers inside the page. Builds what it needs into dist/offline/ when it is missing (--build: again).
Everything is served from one folder on port 8103, so a new version is what it is on a server: other
files in the same place. In front stands a small proxy that can stall, as a bad line does.
--measure compares the first visit with a build without the worker in FOLDER.
Prints one line per check and exits with 1 if anything failed.
"""

import gzip
import http.client
import json
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import BrowserContext, Page, sync_playwright

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "dist/offline"
SERVED = DIST / "served"
PORT, BEHIND = 8103, 8104
BASE = f"http://localhost:{PORT}"
args = sys.argv[1:]
KIND = "demo" if "demo" in args else "real"
SHOTS = Path(args[args.index("--shots") + 1]) if "--shots" in args else None
PLAIN = Path(args[args.index("--measure") + 1]) if "--measure" in args else None

failures: list[str] = []


def check(name: str, ok: object, detail: object = "") -> bool:
    print(("  ok    " if ok else "  FAIL  ") + name + (f"  ({detail})" if detail and not ok else ""), flush=True)
    if not ok:
        failures.append(name)
    return bool(ok)


# ---- The line ---------------------------------------------------------------------------------------


class Line:
    """What the phone sees of the server."""

    stalled = ""  # a pattern: these addresses get no answer
    log: list[tuple[float, str, str, int, int]] = []  # when, method, path, status, bytes as sent with gzip


class Proxy(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_: object) -> None:
        pass

    def pass_on(self) -> None:
        began = time.time()
        size = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(size) if size else None
        while Line.stalled and re.search(Line.stalled, self.path) and time.time() - began < 90:
            time.sleep(0.1)
        try:
            behind = http.client.HTTPConnection("127.0.0.1", BEHIND, timeout=60)
            behind.request(self.command, self.path, body, dict(self.headers))
            res = behind.getresponse()
            data = res.read()
            self.send_response(res.status)
            for name, value in res.getheaders():
                if name.lower() not in ("connection", "content-length", "transfer-encoding", "keep-alive"):
                    self.send_header(name, value)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            sent = len(gzip.compress(data, 6)) if data and "image" not in (res.getheader("Content-Type") or "") else len(data)
            Line.log.append((began, self.command, self.path, res.status, sent + 300))
        except OSError:
            self.close_connection = True

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = do_HEAD = pass_on


def put(name: str) -> None:
    """This version is now on the server, and nothing of the one before."""
    put_folder(DIST / f"{KIND}-{name}")


def put_folder(folder: Path) -> None:
    for _ in range(20):
        shutil.rmtree(SERVED, ignore_errors=True)
        if not SERVED.exists():
            break
        time.sleep(0.2)
    shutil.copytree(folder, SERVED, dirs_exist_ok=True)


def asked(path: str, since: float = 0) -> int:
    return sum(1 for t, _, p, *_ in Line.log if t >= since and p.split("?")[0] == path)


# ---- The phone --------------------------------------------------------------------------------------

STORES = """async () => {
  const all = {};
  for (const name of await caches.keys()) {
    const store = await caches.open(name);
    all[name] = (await store.keys()).map((r) => ({
      path: new URL(r.url).pathname + new URL(r.url).search,
      headers: [...r.headers.keys()],
    }));
  }
  return all;
}"""
LATER = """() => {
  localStorage.setItem('bd.version.looked', String(Date.now() - 3.7e6));
  document.dispatchEvent(new Event('visibilitychange'));
}"""
WRONG = re.compile("পাওয়া যায়নি|এই নামে")
NOTICE = "নতুন সংস্করণ এসেছে"


def phone(browser, width: int = 390, height: int = 844, thrifty: bool = False, **more) -> BrowserContext:
    ctx = browser.new_context(viewport={"width": width, "height": height}, locale="bn", **more)
    if thrifty:
        ctx.add_init_script("Object.defineProperty(NetworkInformation.prototype, 'saveData', { get: () => true })")
    return ctx


def visit(ctx: BrowserContext, path: str) -> Page:
    """A fresh start: whatever was open is closed first."""
    page = ctx.new_page()
    for old in ctx.pages[:-1]:
        old.close()
    page.set_default_timeout(20000)
    page.goto(BASE + path, wait_until="commit")
    return page


def go(page: Page, path: str) -> None:
    """To another page of the open app, as a link does it."""
    page.evaluate("(to) => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', to); dispatchEvent(new PopStateEvent('popstate', { state: history.state })); }", path)


def says(page: Page, text: str, seconds: float = 12) -> bool:
    try:
        page.get_by_text(text, exact=False).locator("visible=true").first.wait_for(timeout=seconds * 1000)
        return True
    except Exception:
        return False


def is_home(page: Page, title: str = "আজ কোথায় যাবেন?", seconds: float = 15) -> bool:
    """The app itself, not the picture of it in index.html."""
    def look() -> bool:
        h1 = page.query_selector("main h1")
        return bool(h1) and h1.inner_text().strip() == title and "ব্র্যাক কেন্দ্র" in page.inner_text("main")
    return bool(until(look, seconds))


def main_text(page: Page) -> str:
    try:
        return " ".join(page.inner_text("main", timeout=3000).split())
    except Exception:
        return " ".join(page.inner_text("body", timeout=3000).split())


def group_text(page: Page) -> str:
    """The open part of a district's page: its text, without what belongs to the reader."""
    until(lambda: page.query_selector("main section[aria-labelledby=group]"), 10)
    return " ".join((page.query_selector("main section[aria-labelledby=group]") or page).inner_text().split())


def until(what, seconds: float = 30):
    end = time.time() + seconds
    while time.time() < end:
        try:
            got = what()
        except Exception:  # the page is just being loaded again
            got = None
        if got:
            return got
        time.sleep(0.25)
    return None


def files_of_build(folder: Path) -> list[str]:
    text = (folder / "sw.js").read_text("utf-8")
    return ["/" + u for u in re.findall(r'"url":"([^"]+)"', text)]


def app_store(stores: dict) -> list[str]:
    return [x["path"] for name, all_ in stores.items() if name.startswith("bd-app-") for x in all_]


def settled(page: Page, wanted: list[str], seconds: float = 90) -> bool:
    """One worker is in charge, no other is on its way, and it has stored these files."""
    calm = """async () => {
      const r = await navigator.serviceWorker.getRegistration();
      return !!navigator.serviceWorker.controller && r?.active?.state === 'activated' && !r.installing && !r.waiting;
    }"""
    return bool(until(lambda: page.evaluate(calm) and set(wanted) <= set(app_store(page.evaluate(STORES))), seconds))


# ---- The checks -------------------------------------------------------------------------------------


def without_a_line(browser) -> None:
    print("\nWithout a line", flush=True)
    ctx = phone(browser)
    page = visit(ctx, "/")
    check("first visit: home", is_home(page))
    check("first visit: the page doesn't wait for a worker", not page.evaluate("!!navigator.serviceWorker.controller"))
    build = files_of_build(SERVED)
    own = [f for f in build if "/sample/" not in f]
    check("worker in charge, all files of the app stored", settled(page, own), len(app_store(page.evaluate(STORES))))

    rows = page.evaluate("fetch('/api/v1/service-points/map', { headers: { Authorization: 'Bearer mock.staff' } }).then((r) => r.json())")["rows"]
    centres = [str(r[0]) for r in rows if str(r[1]) == "82"]
    seen, unseen = centres[0], centres[1]
    for path, text in [("/d/rajbari", "পাতা"), ("/d/kushtia", "কেন্দ্র"), (f"/o/{seen}", "ব্র্যাক"), ("/map", "কেন্দ্র"), (f"/route/rajbari/o-{seen}", "কিমি"), ("/route/rajbari/dhaka", "কিমি")]:
        page = visit(ctx, path)
        says(page, text)
        page.wait_for_load_state("networkidle")
    centre = visit(ctx, f"/o/{seen}")
    centre.wait_for_selector("main h1")
    name = centre.inner_text("main h1")
    district = visit(ctx, "/d/rajbari")
    says(district, "রাজবাড়ী")
    text = group_text(district)
    time.sleep(1)

    stores = district.evaluate(STORES)
    kept = [x for name_, all_ in stores.items() if not name_.startswith("bd-app-") for x in all_]
    bad = [x["path"] for x in kept if re.search(r"/(me|account|auth|game|uploads|submissions|review)(/|$)|search|\?", x["path"])]
    check("nothing private stored", not bad, bad)
    check("no token stored with an answer", not any("authorization" in x["headers"] for all_ in stores.values() for x in all_))
    if KIND == "real":
        have = {x["path"] for x in kept}
        need = {"/api/v1/atlas", "/api/v1/admin-areas", "/api/v1/service-points/map", "/api/v1/districts/82/guide", f"/api/v1/service-points/{seen}"}
        check("what was read is stored", need <= have, need - have)
        again = [status for _, _, path, status, _ in Line.log if path == "/api/v1/atlas"]
        check("asked again for the store: the server only says that nothing has changed", again[:1] == [200] and set(again[1:]) == {304}, again)
    check("seen photos stored", any(x["path"].startswith("/photos/") for x in kept))

    ctx.set_offline(True)
    cut = district.evaluate("fetch('/places/44.json').then(() => false, () => true)")
    check("the line is cut for the worker too", cut)

    page = visit(ctx, "/")
    check("home opens", is_home(page))
    check("the map is lit", not says(page, "মানচিত্র আসেনি", 2) and page.query_selector("canvas"))
    page = visit(ctx, "/d/rajbari")
    check("a district seen before opens as it was", len(text) > 200 and group_text(page) == text, (text[:300], group_text(page)[:300]))
    page = visit(ctx, f"/o/{seen}")
    check("a centre seen before opens", says(page, name))
    page = visit(ctx, "/map")
    check("the map opens", until(lambda: re.search("৪,০[০-৯]{2}", main_text(page)), 12) and not says(page, "মানচিত্র আসেনি", 1), main_text(page)[:200])
    page = visit(ctx, "/route/rajbari/dhaka")
    check("a journey seen before opens", says(page, "কিমি"))
    page = visit(ctx, "/route/dhaka/kushtia")
    check("a journey is worked out on the phone", says(page, "কিমি"))

    for title, path in [("district with a text", "/d/tangail"), ("district", "/d/bandarban"), ("centre", f"/o/{unseen}"), ("journey to a centre", f"/route/dhaka/o-{unseen}")]:
        page = visit(ctx, path)
        said = says(page, "এই ফোনে রাখা নেই")
        now = main_text(page)
        check(f"not seen before, {title}: says so, with a way to try again", said and "ইন্টারনেট নেই" in now and "আবার চেষ্টা করুন" in now and not WRONG.search(now), now[:300])
    page = visit(ctx, "/find")
    page.fill("main input", "Pangsha")
    check("search says that centres need a line", until(lambda: re.search("ইন্টারনেট|লাইন", main_text(page)), 12) and "পাওয়া যায়নি" not in main_text(page), main_text(page)[:200])
    if KIND == "real":
        page = visit(ctx, "/me")
        check("my visits say that they are not kept", says(page, "ফোনে রাখা হয় না") and "আবার চেষ্টা করুন" in main_text(page))

    if KIND == "real":
        page = visit(ctx, "/")
        is_home(page)
        page.evaluate("document.querySelector('main h1').dataset.mark = 'same'")
        account = "header a[aria-label='আমার অ্যাকাউন্ট']"
        check("who is reading isn't known", page.inner_text(account).strip() == "")
        since = time.time()
        ctx.set_offline(False)
        check("the line is back: the page goes on as the person's own", until(lambda: page.inner_text(account).strip(), 15) and page.query_selector("main h1[data-mark=same]"))
        check("and what came from the phone is asked for again", until(lambda: asked("/api/v1/atlas", since), 10))
        ctx.set_offline(True)
    page = visit(ctx, f"/o/{unseen}")
    says(page, "এই ফোনে রাখা নেই")
    page.get_by_role("button", name="আবার চেষ্টা করুন").click()
    time.sleep(1)
    check("trying again without a line changes nothing", "এই ফোনে রাখা নেই" in main_text(page))
    ctx.set_offline(False)
    check("the line is back: the page comes by itself", until(lambda: page.query_selector("main h1 [lang=en]"), 15) and not WRONG.search(main_text(page)), main_text(page)[:200])
    ctx.close()


def slow_line(browser) -> None:
    print("\nA line that stalls", flush=True)
    ctx = phone(browser)
    page = visit(ctx, "/d/rajbari")
    settled(page, [f for f in files_of_build(SERVED) if "/sample/" not in f])
    page = visit(ctx, "/d/tangail")
    page.wait_for_load_state("networkidle")
    page = visit(ctx, "/")
    says(page, "ব্র্যাক কেন্দ্র")
    page.wait_for_load_state("networkidle")
    Line.stalled = "."
    began = time.time()
    go(page, "/d/tangail")
    ok = until(lambda: page.query_selector("main nav[aria-label='পাতার অংশ']"), 30)
    first = time.time() - began
    check(f"a page change waits about 3 seconds at most ({first:.1f} s)", ok and first < 5)
    began = time.time()
    page = visit(ctx, "/d/rajbari")
    ok = until(lambda: page.query_selector("main nav[aria-label='পাতার অংশ']"), 40)
    start = time.time() - began
    check(f"the app starts all the same ({start:.1f} s)", ok and start < 12)
    began = time.time()
    go(page, "/d/tangail")
    ok = until(lambda: page.query_selector("main nav[aria-label='পাতার অংশ']"), 30)
    check(f"after that a stored page opens at once ({time.time() - began:.1f} s)", ok and time.time() - began < 2)
    Line.stalled = ""
    ctx.close()


COVERED = """(end) => {
  scrollTo(0, end ? document.body.scrollHeight : 0);
  const notice = [...document.querySelectorAll('[role=status] > div')].find((d) => d.textContent.includes('নতুন সংস্করণ'));
  if (!notice) return ['no notice'];
  const n = notice.getBoundingClientRect();
  return [...document.querySelectorAll('main a, main button')].filter((el) => {
    const r = el.getBoundingClientRect();
    const main = [...el.classList].some((c) => /main/.test(c)) || end;
    return main && r.height && r.top < n.bottom && r.bottom > n.top && r.left < n.right && r.right > n.left;
  }).map((el) => el.textContent.trim());
}"""


def new_version(browser) -> None:
    print("\nA new version", flush=True)
    put("1")
    ctx = phone(browser)
    page = visit(ctx, "/")
    settled(page, [f for f in files_of_build(SERVED) if "/sample/" not in f])
    old_store = [n for n in page.evaluate("caches.keys()") if n.startswith("bd-app-")]
    since = time.time()
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    time.sleep(1.5)
    check("back to the front within the hour: nobody looks", asked("/sw.js", since) == 0)
    put("2")
    page.evaluate(LATER)
    check("back an hour later: the notice", says(page, NOTICE, 40))
    check("the server was asked once", asked("/sw.js", since) == 1, asked("/sw.js", since))
    check("the open page is still the old one", "নতুন" not in page.inner_text("main h1"))
    for path in ["/", "/d/rajbari", "/d/kushtia", "/map/d/rajbari", "/route/rajbari/dhaka", "/me", "/find"]:
        go(page, path)
        time.sleep(1.5)
        for end in (False, True):
            covered = page.evaluate(COVERED, end)
            check(f"it lies over no button that matters: {path}{' (end)' if end else ''}", not covered, covered)
    if SHOTS:
        pictures(ctx, page)
    go(page, "/")
    page.get_by_role("button", name="চালু করুন").click()
    check("the button switches", until(lambda: "নতুন" in page.inner_text("main h1"), 20))
    until(lambda: page.evaluate("!!navigator.serviceWorker.controller"))
    stores = page.evaluate(STORES)
    names = [n for n in stores if n.startswith("bd-app-")]
    check("no old shell left", len(names) == 1 and names != old_store, names)
    want = set(files_of_build(DIST / f"{KIND}-2"))
    check("nor any old file", set(app_store(stores)) <= want, set(app_store(stores)) - want)
    ctx.set_offline(True)
    page = visit(ctx, "/")
    check("and it opens without a line", is_home(page, "আজ কোথায় যাবেন? নতুন"))
    page = visit(ctx, "/d/rajbari")
    check("with the pages of before", until(lambda: page.query_selector("main nav[aria-label='পাতার অংশ']"), 10))
    ctx.set_offline(False)

    print("\nA new version, and nobody presses the button", flush=True)
    put("1")
    page = visit(ctx, "/")
    is_home(page)
    settled(page, [f for f in files_of_build(SERVED) if "/sample/" not in f])
    put("2")
    page.evaluate(LATER)
    says(page, NOTICE, 40)
    page.get_by_role("button", name="এখন নয়").click()
    check("closed with the cross, the notice is gone", until(lambda: NOTICE not in page.inner_text("body"), 3))
    ctx.set_offline(True)
    empty = ctx.new_page()
    page.close()
    time.sleep(2)  # Chrome changes the worker once the last page is gone
    page = visit(ctx, "/")
    empty.is_closed()
    check("the next start opens the new one, even without a line", is_home(page, "আজ কোথায় যাবেন? নতুন"), page.inner_text("body")[:200])
    ctx.set_offline(False)
    ctx.close()

    print("\nReloaded instead of closed", flush=True)
    put("1")
    ctx = phone(browser)
    page = visit(ctx, "/")
    settled(page, [f for f in files_of_build(SERVED) if "/sample/" not in f])
    put("2")
    page.reload(wait_until="commit")
    check("the page is the new one", is_home(page, "আজ কোথায় যাবেন? নতুন"))
    check("the new worker takes over without a question", until(lambda: page.evaluate(STORES) and len(app_store(page.evaluate(STORES))) and set(app_store(page.evaluate(STORES))) <= want, 40) and NOTICE not in page.inner_text("body"))
    ctx.close()


def new_version_slowly(browser) -> None:
    print("\nA new version on a bad line", flush=True)
    put("1")
    ctx = phone(browser)
    page = visit(ctx, "/")
    settled(page, [f for f in files_of_build(SERVED) if "/sample/" not in f])
    put("2")
    Line.stalled = "^/assets/"  # its page comes, its files don't
    began = time.time()
    page = visit(ctx, "/")
    took = time.time() - began if is_home(page, seconds=30) else 99
    check(f"the version on the phone opens meanwhile ({took:.1f} s)", took < 7)
    Line.stalled = ""
    check("the new one is offered once it has come", says(page, NOTICE, 60))
    ctx.close()


def old_files_gone(browser) -> None:
    print("\nThe server has new files while the app is open", flush=True)
    put("1")
    ctx = phone(browser, thrifty=True)
    page = visit(ctx, "/")
    settled(page, ["/index.html"])
    time.sleep(2)
    kept = [f for f in app_store(page.evaluate(STORES)) if "/sample/" not in f]
    all_ = [f for f in files_of_build(SERVED) if "/sample/" not in f]
    check("data saver: only what was used is stored", 5 < len(kept) < len(all_) * 0.7, f"{len(kept)} of {len(all_)}")
    ctx.set_offline(True)
    go(page, "/brac")
    check("a page whose code isn't on the phone says so", says(page, "পাতাটি এই ফোনে রাখা নেই") and "ইন্টারনেট নেই" in main_text(page))
    ctx.set_offline(False)
    check("and comes by itself when the line is back", until(lambda: "এই ফোনে রাখা নেই" not in main_text(page) and len(main_text(page)) > 200, 20))
    page = visit(ctx, "/")
    is_home(page)
    time.sleep(1)
    put("2")
    loads: list[str] = []
    page.on("request", lambda r: loads.append(r.url) if r.is_navigation_request() else None)
    go(page, "/play")
    check("an old page finds its way: loaded again, once", until(lambda: "৬০ সেকেন্ডে" in main_text(page) and len(loads) == 1, 25), (loads, main_text(page)[:120]))
    go(page, "/")
    check("as the new version", is_home(page, "আজ কোথায় যাবেন? নতুন"))
    for f in (SERVED / "assets").glob("StoriesPage-*.js"):
        f.unlink()
    loads.clear()
    go(page, "/stories")
    said = until(lambda: "পাতাটি নামানো যায়নি" in main_text(page), 15)
    time.sleep(4)
    check("a file that is missing for good: once, then the error page", said and len(loads) == 1, (loads, main_text(page)[:120]))
    ctx.close()


def switched_off(browser) -> None:
    print("\nSwitched off for everybody (VITE_OFFLINE=0)", flush=True)
    put("1")
    ctx = phone(browser)
    page = visit(ctx, "/")
    settled(page, [f for f in files_of_build(SERVED) if "/sample/" not in f])
    put("off")
    page = visit(ctx, "/")
    loads: list[str] = []
    page.on("request", lambda r: loads.append(r.url) if r.is_navigation_request() else None)
    gone = until(lambda: page.evaluate("navigator.serviceWorker.getRegistrations().then(async (r) => !r.length && !(await caches.keys()).length)"), 30)
    check("worker and stores are gone", gone)
    time.sleep(6)
    check("the app works and doesn't go round in circles", says(page, "ব্র্যাক কেন্দ্র") and len(loads) <= 1, loads)
    page = visit(ctx, "/d/rajbari")
    time.sleep(6)
    check("no worker comes back", page.evaluate("navigator.serviceWorker.getRegistrations().then((r) => r.length === 0)"))
    put("1")
    page = visit(ctx, "/")
    check("switched on again it is back", settled(page, ["/index.html"]))
    ctx.close()


def signing_out(browser) -> None:
    print("\nSigning out", flush=True)
    put("1")
    ctx = phone(browser)
    page = visit(ctx, "/d/rajbari")
    settled(page, ["/index.html"])
    until(lambda: any(n.startswith("bd-content") for n in page.evaluate(STORES)))
    # This build signs the sample person in again at once, so a mark shows whether the stores went.
    page.evaluate("Promise.all(['bd-content-1', 'bd-photos-1'].map((n) => caches.open(n).then((c) => c.put('/mark', new Response('x')))))")
    before = app_store(page.evaluate(STORES))
    go(page, "/account")
    with page.expect_navigation(timeout=20000):
        page.get_by_role("button", name="সাইন আউট").click()
    page.wait_for_load_state("load")
    left = page.evaluate(STORES)
    check("nothing that was read is left", not any(x["path"] == "/mark" for all_ in left.values() for x in all_))
    check("the app itself stays", set(before) <= set(app_store(left)), len(app_store(left)))
    ctx.close()


def server(browser) -> None:
    print("\nThe server", flush=True)
    with urllib.request.urlopen(BASE + "/sw.js") as r:
        check("sw.js: right type, never old", "javascript" in r.headers["Content-Type"] and r.headers["Cache-Control"] == "no-cache", dict(r.headers))


def pictures(ctx: BrowserContext, page: Page) -> None:
    SHOTS.mkdir(parents=True, exist_ok=True)
    for width, height in ((390, 844), (320, 568)):
        page.set_viewport_size({"width": width, "height": height})
        for theme in ("dark", "light"):
            go(page, "/account")
            page.get_by_text("রাত" if theme == "dark" else "দিন", exact=True).first.click()
            go(page, "/map/d/rajbari")
            time.sleep(2.5)
            page.screenshot(path=str(SHOTS / f"notice-{width}-{theme}.png"))
            go(page, "/d/rajbari")
            time.sleep(2)
            page.screenshot(path=str(SHOTS / f"notice-d-{width}-{theme}.png"))
            ctx.set_offline(True)
            go(page, "/o/999999")
            says(page, "এই ফোনে রাখা নেই")
            time.sleep(1)
            page.screenshot(path=str(SHOTS / f"noline-{width}-{theme}.png"))
            ctx.set_offline(False)
    page.set_viewport_size({"width": 390, "height": 844})


def measure(browser) -> None:
    print("\nBytes of the first visit (as sent with gzip, 300 for the headers of each answer)", flush=True)
    for name, folder in (("without the worker", PLAIN), ("with it", DIST / f"{KIND}-1")):
        put_folder(folder)
        ctx = phone(browser)
        began = time.time()
        page = visit(ctx, "/")
        says(page, "ব্র্যাক কেন্দ্র")
        usable = time.time()
        time.sleep(30)
        first = [x for x in Line.log if began <= x[0] <= usable]
        after = [x for x in Line.log if x[0] > usable]
        print(f"  {name}: until usable {sum(x[4] for x in first) / 1024:.1f} KB in {len(first)} answers, after that {sum(x[4] for x in after) / 1024:.1f} KB in {len(after)}", flush=True)
        ctx.close()


def main() -> int:
    for name, flags in (("1", []), ("2", ["--next"]), ("off", ["--off"])):
        out = DIST / f"{KIND}-{name}"
        if "--build" in args or not (out / "sw.js").exists():
            print(f"Building {out.name}", flush=True)
            subprocess.run(["node", "tests/tools/offline-build.mjs", str(out), *(["--demo"] if KIND == "demo" else []), *flags], cwd=ROOT, check=True)
    put("1")
    node = subprocess.Popen(["node", "mocks/serve.mjs", "--app", str(SERVED), "--port", str(BEHIND)], cwd=ROOT, stdout=subprocess.DEVNULL)
    proxy = ThreadingHTTPServer(("127.0.0.1", PORT), Proxy)
    proxy.daemon_threads = True
    threading.Thread(target=proxy.serve_forever, daemon=True).start()
    try:
        def up() -> bool:
            try:
                return urllib.request.urlopen(f"http://127.0.0.1:{BEHIND}/", timeout=2).status == 200
            except OSError:
                return False
        if not until(up, 90):
            raise SystemExit("The server didn't start")
        steps = [server, without_a_line, slow_line, new_version, new_version_slowly, old_files_gone, switched_off]
        if KIND == "real":
            steps.append(signing_out)
        if PLAIN:
            steps = [measure]
        only = [a for a in args if a in {f.__name__ for f in steps}]
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="chrome")
            for step in steps:
                if only and step.__name__ not in only:
                    continue
                Line.stalled = ""
                try:
                    step(browser)
                except Exception as e:  # the other parts still say something
                    Line.stalled = ""
                    check(f"{step.__name__} ran to the end", False, e)
            browser.close()
    finally:
        node.terminate()
        proxy.shutdown()
    print(f"\n{len(failures)} failed" if failures else "\nAll fine")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
