# sheet.py <base> <out.png> <theme> <WxH> <wait_ms> <path> [<path> ...]   one picture with every screen side by side
import io, sys, json
from PIL import Image
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')
base, out, theme, size, wait = sys.argv[1:6]
W, H = map(int, size.split('x'))
phone = W < 1024
ims = []
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    c = b.new_context(viewport={'width': W, 'height': H}, has_touch=phone, is_mobile=phone, device_scale_factor=1)
    g = c.new_page()
    g.on('pageerror', lambda e: print('PAGEERR', str(e)[:300]))
    g.on('console', lambda m: print('console', m.type, m.text[:200]) if m.type == 'error' else None)
    for path in sys.argv[6:]:
        path, _, y = path.partition('@')
        g.goto(base + path + ('&' if '?' in path else '?') + 'theme=' + theme, wait_until='commit', timeout=60000)
        g.wait_for_selector('main h1, main h2, main input', state='attached', timeout=60000)
        g.wait_for_timeout(int(wait))
        if y:
            if y == 'full':
                ims.append(Image.open(io.BytesIO(g.screenshot(full_page=True))).convert('RGB')); continue
            g.evaluate(f'window.scrollTo(0,{y})'); g.wait_for_timeout(500)
        ims.append(Image.open(io.BytesIO(g.screenshot())).convert('RGB'))
    b.close()
HH = max(i.height for i in ims); WW = sum(i.width for i in ims) + 12 * (len(ims) - 1)
s = Image.new('RGB', (WW, HH), (128, 128, 128)); x = 0
for i in ims: s.paste(i, (x, 0)); x += i.width + 12
s.save(out); print('saved', out, s.size)
