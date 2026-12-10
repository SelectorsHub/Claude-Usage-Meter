import asyncio, pathlib, sys, json
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1])
BASE = open('chip.py').read().split('STUB = r"""')[1].split('"""')[0]
def stub(store):
    s = BASE.replace("storage:{ local:{ get:(k,cb)=>{ if(typeof cb==='function'){cb({});return;} return Promise.resolve({}); }, set:(o,cb)=>{if(cb)cb();return Promise.resolve();}",
      "storage:{ local:{ get:(k,cb)=>{ const ks=typeof k==='string'?[k]:Array.isArray(k)?k:Object.keys(k||{}); const o={}; for(const x of ks) if(x in window.__store) o[x]=window.__store[x]; if(typeof cb==='function'){cb(o);return;} return Promise.resolve(o); }, set:(o,cb)=>{Object.assign(window.__store,o); if(cb)cb();return Promise.resolve();}")
    assert s != BASE
    return "window.__store=" + json.dumps(store) + "; window.__opened=[]; window.open=(u)=>{window.__opened.push(u);return null;};\n" + s
async def scenario(b, name, store, click=None, shot=None):
    pg = await b.new_page(viewport={'width':1300,'height':760}, color_scheme='dark')
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.add_init_script(stub(store))
    html = pathlib.Path('real-newchat.html').read_text(encoding='utf-8')
    async def handler(route, _r=None): await route.fulfill(body=html, content_type="text/html; charset=utf-8")
    await pg.route("https://claude.ai/new", handler)
    await pg.goto("https://claude.ai/new")
    await pg.add_style_tag(content=(ext/'overlay.css').read_text())
    for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
        await pg.add_script_tag(content=(ext/f).read_text())
    await pg.wait_for_timeout(12500)
    card = await pg.evaluate("""() => { const c=document.querySelector('.cut-wn-nudge'); if(!c) return null;
        return { items:[...c.querySelectorAll('li')].map(l=>l.innerText), note:(c.querySelector('.cut-wn-support-note')||{}).innerText||null,
                 buttons:[...c.querySelectorAll('.cut-nudge-actions button')].map(b=>b.innerText.trim()) } }""")
    print(f"\n== {name}\ncard:", json.dumps(card, ensure_ascii=False))
    if shot and card: await pg.screenshot(path=shot)
    if click and card:
        await pg.click(f'[data-cut="{click}"]'); await pg.wait_for_timeout(600)
        r = await pg.evaluate("""() => ({ opened: window.__opened, donate: !!window.__store.donate_clicked_at,
             projPulse: !!document.querySelector('#cut-projects-btn.cut-wn-point') })""")
        print("after", click + ":", r)
    st = await pg.evaluate("({seen: window.__store.whats_new_seen || null, supportAt: !!window.__store.support_nudge_at})")
    print("stored:", st, "errors:", errs[:2])
    await pg.close()
async def main():
    old = 1700000000000
    base = {"whats_new_pending":"1.6.3","whats_new_from":"1.6.2","install_at":old}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await scenario(b, "updated user, never donated -> Support", dict(base), click="wn-support", shot="wn-card.png")
        await scenario(b, "same, clicks Try it", dict(base), click="wn-go")
        await scenario(b, "already donated -> no ask", dict(base, donate_clicked_at=old))
        import time
        await scenario(b, "rating card showed 2h ago -> waits", dict(base, rate_nudge_at=int(time.time()*1000)-2*3600*1000))
        await scenario(b, "fresh install (no pending) -> nothing", {"install_at": int(time.time()*1000)})
        await b.close()
asyncio.run(main())
