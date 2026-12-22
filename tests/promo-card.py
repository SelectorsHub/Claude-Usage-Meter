# v1.6.5: the "Now available" card with the Grok row, and who sees it.
# Usage (from tests/): python3 promo-card.py <path-to-extension-folder>
import asyncio, pathlib, sys, json, time
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1])
BASE = open('chip.py').read().split('STUB = r"""')[1].split('"""')[0]
def stub(store):
    s = BASE.replace("storage:{ local:{ get:(k,cb)=>{ if(typeof cb==='function'){cb({});return;} return Promise.resolve({}); }, set:(o,cb)=>{if(cb)cb();return Promise.resolve();}",
      "storage:{ local:{ get:(k,cb)=>{ const ks=typeof k==='string'?[k]:Array.isArray(k)?k:Object.keys(k||{}); const o={}; for(const x of ks) if(x in window.__store) o[x]=window.__store[x]; if(typeof cb==='function'){cb(o);return;} return Promise.resolve(o); }, set:(o,cb)=>{Object.assign(window.__store,o); if(cb)cb();return Promise.resolve();}")
    assert s != BASE
    return "window.__store=" + json.dumps(store) + ";\n" + s
fails = 0
async def scenario(b, name, store, expect, scheme='dark', click_x=False, shot=None):
    global fails
    pg = await b.new_page(viewport={'width':1300,'height':760}, color_scheme=scheme, device_scale_factor=2)
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.add_init_script(stub(store))
    html = pathlib.Path('real-newchat.html').read_text(encoding='utf-8')
    async def page(route, _r=None): await route.fulfill(body=html, content_type="text/html; charset=utf-8")
    async def icon(route, _r=None):
        f = ext / "icons" / route.request.url.split("/icons/")[1].split("?")[0]
        await route.fulfill(body=f.read_bytes(), content_type="image/svg+xml" if f.suffix == ".svg" else "image/png")
    await pg.route("https://claude.ai/new", page)
    await pg.route("**/icons/**", icon)
    await pg.goto("https://claude.ai/new")
    await pg.add_style_tag(content=(ext/'overlay.css').read_text())
    for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
        await pg.add_script_tag(content=(ext/f).read_text())
    await pg.wait_for_timeout(13500)
    rows = await pg.evaluate("""() => { const c=document.querySelector('.cut-mp'); if(!c) return null;
        return [...c.querySelectorAll('.cut-mp-row')].map(r => ({ id:r.dataset.mp, name:r.querySelector('.cut-mp-name').innerText,
          href:r.href, logo:!!r.querySelector('.cut-mp-logo svg'), btn:r.querySelector('.cut-mp-btn').innerText })) }""")
    got = [r["id"] for r in rows] if rows else []
    ok = got == expect and all(r["logo"] for r in (rows or [])) and not errs
    if shot and rows:
        await pg.locator('.cut-mp').screenshot(path=shot)
        await pg.screenshot(path=shot.replace('.png', '-page.png'))
    extra = ""
    if click_x and rows:
        await pg.click('.cut-mp-x'); await pg.wait_for_timeout(400)
        st = await pg.evaluate("({ids: window.__store.meters_promo_closed_ids, at: !!window.__store.meters_promo_closed, gone: !document.querySelector('.cut-mp')})")
        ok = ok and st["ids"] == ["chatgpt","gemini","grok"] and st["at"] and st["gone"]
        extra = " | after x: " + json.dumps(st)
    if not ok: fails += 1
    print(("PASS " if ok else "FAIL ") + name + " -> " + json.dumps(got) + extra + (" errors: " + str(errs[:2]) if errs else ""))
    if rows and name.startswith("A"): print("     grok row:", json.dumps(rows[-1]))
    await pg.close()
async def main():
    old = 1700000000000; now = int(time.time()*1000)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await scenario(b, "A  test build: all three rows (dark)", {"install_at": old, "cut_test_build": True}, ["chatgpt","gemini","grok"], shot="/home/claude/work/promo-dark.png")
        await scenario(b, "A2 test build: all three rows (light)", {"install_at": old, "cut_test_build": True}, ["chatgpt","gemini","grok"], scheme='light', shot="/home/claude/work/promo-light.png")
        await scenario(b, "B  existing user, never closed: three rows; x records all three", {"install_at": old}, ["chatgpt","gemini","grok"], click_x=True)
        await scenario(b, "C  closed the ChatGPT/Gemini card before 1.6.5: Grok only", {"install_at": old, "meters_promo_closed": old}, ["grok"], shot="/home/claude/work/promo-grok-only.png")
        await scenario(b, "D  closed the three-row card: nothing", {"install_at": old, "meters_promo_closed": now, "meters_promo_closed_ids": ["chatgpt","gemini","grok"]}, [])
        await scenario(b, "E  installed ChatGPT + Gemini from the card: Grok only", {"install_at": old, "meters_promo_clicked": {"chatgpt": old, "gemini": old}}, ["grok"])
        await scenario(b, "F  installed Grok from the card, closed the old one: nothing", {"install_at": old, "meters_promo_closed": old, "meters_promo_clicked": {"grok": now}}, [])
        await scenario(b, "G  fresh install today: nothing yet", {"install_at": now}, [])
        await scenario(b, "H  another card shown yesterday: waits", {"install_at": old, "tools_nudge_at": now - 24*3600*1000}, [])
        await b.close()
    print("\nRESULT: " + ("FAIL (%d)" % fails if fails else "PASS - Now available card"))
    sys.exit(1 if fails else 0)
asyncio.run(main())
