# v1.6.5: "More tools" in the logo menu and the popup drawer.
# Usage (from tests/): python3 more-tools.py <path-to-extension-folder> [shot-dir]
import asyncio, pathlib, sys, json, mimetypes
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1]).resolve(); shots = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
STUB = open('chip.py').read().split('STUB = r"""')[1].split('"""')[0]
WANT_IN = ["ChatGPT Usage Meter", "Gemini Usage Meter", "Grok Usage Meter"]; WANT_OUT = ["Testing Daily", "Bookmarks Finder"]
fails = 0
def check(name, items, extra_ok=True):
    global fails
    names = [i["name"] for i in items]
    ok = names[:3] == WANT_IN and not any(n in names for n in WANT_OUT) and all(i["desc"] and "." not in i["desc"][:8] for i in items) and extra_ok
    if not ok: fails += 1
    print(("PASS " if ok else "FAIL ") + name + " (%d): " % len(names) + ", ".join(names))
    for i in items[:3]: print("     ", i["name"], "|", i["desc"], "|", i["href"])
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # ---- logo menu on the mock claude.ai page ----
        pg = await b.new_page(viewport={'width':1300,'height':760}, color_scheme='dark', device_scale_factor=2)
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script("window.__store={install_at:1700000000000};\n" + STUB)
        html = pathlib.Path('real-newchat.html').read_text(encoding='utf-8')
        async def page(route, _r=None): await route.fulfill(body=html, content_type="text/html; charset=utf-8")
        async def icon(route, _r=None):
            f = ext / "icons" / route.request.url.split("/icons/")[1].split("?")[0]
            if not f.exists(): return await route.fulfill(status=404, body="")
            await route.fulfill(body=f.read_bytes(), content_type=mimetypes.guess_type(f.name)[0] or "image/png")
        await pg.route("https://claude.ai/new", page); await pg.route("**/icons/**", icon)
        await pg.goto("https://claude.ai/new")
        await pg.add_style_tag(content=(ext/'overlay.css').read_text())
        for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
            await pg.add_script_tag(content=(ext/f).read_text())
        await pg.wait_for_timeout(2500)
        await pg.click('[data-cut="logo"]'); await pg.wait_for_timeout(900)
        items = await pg.evaluate("""() => [...document.querySelectorAll('.cut-lm .cut-lm-item')].map(a => ({ name:a.querySelector('.cut-lm-name').innerText,
            desc:a.querySelector('.cut-lm-desc').innerText, href:a.href, icon:!!a.querySelector('canvas.cut-lm-icon'),
            cut:a.querySelector('.cut-lm-name').scrollWidth > a.querySelector('.cut-lm-name').clientWidth + 1 }))""")
        check("logo menu", items, all(i["icon"] for i in items) and not any(i["cut"] for i in items[:3]) and not errs)
        if errs: print("   errors:", errs[:2])
        if shots: await pg.locator('.cut-lm').screenshot(path=str(shots/"more-tools-logo-menu.png"))
        await pg.close()
        # ---- popup drawer ----
        pg = await b.new_page(viewport={'width':320,'height':900}, color_scheme='dark', device_scale_factor=2)
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script("window.__store={};\n" + STUB)
        async def extfile(route, _r=None):
            f = ext / route.request.url.split("https://ext.test/")[1].split("?")[0]
            if not f.exists(): return await route.fulfill(status=404, body="")
            await route.fulfill(body=f.read_bytes(), content_type=(mimetypes.guess_type(f.name)[0] or "application/octet-stream") + ("; charset=utf-8" if f.suffix in (".html",".js",".css") else ""))
        await pg.route("https://ext.test/**", extfile)
        await pg.goto("https://ext.test/popup/popup.html"); await pg.wait_for_timeout(800)
        await pg.click('#sh-tools-toggle'); await pg.wait_for_timeout(400)
        items = await pg.evaluate("""() => [...document.querySelectorAll('#sh-tools-grid .sh-t-card')].map(a => ({ name:a.querySelector('.sh-t-name').innerText,
            desc:a.querySelector('.sh-t-desc').innerText, href:a.href, cut:a.querySelector('.sh-t-name').scrollWidth > a.querySelector('.sh-t-name').clientWidth + 1 }))""")
        check("popup drawer", items, not any(i["cut"] for i in items))
        if any(i["cut"] for i in items): print("   names cut off:", [i["name"] for i in items if i["cut"]])
        if shots: await pg.locator('#sh-tools').screenshot(path=str(shots/"more-tools-popup.png"))
        await pg.close(); await b.close()
    src = (ext/'content-script.js').read_text()
    rot = src.split("const SH_TOOLS = [")[1].split("];")[0]
    import re
    names = re.findall(r'name: "([^"]+)"', rot)
    ok = names[:3] == WANT_IN and not any(n in names for n in WANT_OUT)
    globals()['fails'] += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + "sidebar row rotation (%d): " % len(names) + ", ".join(names))
    print("\nRESULT: " + ("FAIL (%d)" % fails if fails else "PASS - More tools"))
    sys.exit(1 if fails else 0)
asyncio.run(main())
