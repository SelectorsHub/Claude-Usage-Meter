# v1.6.6: Personal projects (/code/project/chan_...) are learned from the page and listed in the Projects menu.
# Usage (from tests/): python3 personal-projects.py <path-to-extension-folder> [shot-dir]
import asyncio, pathlib, sys, json
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1]).resolve(); shots = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
STUB = open('chip.py').read().split('STUB = r"""')[1].split('"""')[0]
a = "storage:{ local:{ get:(k,cb)=>{ if(typeof cb==='function'){cb({});return;} return Promise.resolve({}); }, set:(o,cb)=>{if(cb)cb();return Promise.resolve();}"
b = ("storage:{ local:{ get:(k,cb)=>{ const ks=typeof k==='string'?[k]:Array.isArray(k)?k:Object.keys(k||{}); const o={}; for(const x of ks) if(x in window.__store) o[x]=window.__store[x];"
     " if(typeof cb==='function'){cb(o);return;} return Promise.resolve(o); }, set:(o,cb)=>{Object.assign(window.__store,JSON.parse(JSON.stringify(o)));if(cb)cb();return Promise.resolve();}")
assert a in STUB; STUB = STUB.replace(a, b)
GROK = "chan_01G8SQf6wCqhifbaHDz9Gyd5"; AIUM = "chan_01AbCdEfGhJkLmNpQrStUvWx"
# the cards as claude.ai/projects renders them: a link holding the name, then a "Personal" tag
# As on the live site: the project's icon can be a text glyph in front of the name, and a project's
# threads are links underneath its address.
CARDS = ('<div id="cards"><a href="/code/project/%s"><span>\u25a4</span><div>Grok Usage Meter</div><div>Personal</div></a>'
         '<a href="/code/project/chan_01G8SQf6wCqhifbaHDz9Gyd5/thread/abc"><div>Add video tutorial to product page</div></a>'
         '<a href="/code/project/chan_01OnlyIcon"><span aria-hidden="true">Hidden label</span><span>\U0001F3A5</span></a>'
         '<a href="/code/project/%s"><div>  AI Usage Meter </div><div>Personal</div></a>'
         '<a href="/project/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"><div>ChatGPT Usage Meter</div><div>Classic</div></a></div>') % (GROK, AIUM)
fails = 0
def ok(name, cond, extra=None):
    global fails
    if not cond: fails += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  " + json.dumps(extra, default=str)[:300]))
async def boot(b, store, path="/new"):
    pg = await b.new_page(viewport={'width':1300,'height':760}, color_scheme='dark', device_scale_factor=2)
    pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.add_init_script("window.__store=" + json.dumps(store) + ";\n" + STUB)
    html = pathlib.Path('real-newchat.html').read_text(encoding='utf-8')
    async def handler(route, _r=None): await route.fulfill(body=html, content_type="text/html; charset=utf-8")
    await pg.route("https://claude.ai/**", handler); await pg.goto("https://claude.ai" + path)
    await pg.add_style_tag(content=(ext/'overlay.css').read_text())
    for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
        await pg.add_script_tag(content=(ext/f).read_text())
    await pg.wait_for_timeout(2500)
    return pg
rows = """() => [...document.querySelectorAll('#cut-projects-pop .cut-proj-item')].map(a => ({ name:a.querySelector('.cut-proj-name').innerText, href:a.href, x:!!a.querySelector('.cut-proj-forget') }))"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # 1. nothing learned yet: only the API's projects
        pg = await boot(b, {"install_at": 1})
        await pg.click("#cut-projects-btn"); await pg.wait_for_timeout(400)
        r = await pg.evaluate(rows)
        ok("before: only the API's projects are listed", [x["name"] for x in r] == ["ChatGPT Usage Meter", "SHub MCP"], r)
        await pg.keyboard.press("Escape")
        # 2. claude.ai shows its project cards (as on claude.ai/projects)
        await pg.evaluate("(h) => { const d = document.createElement('div'); d.innerHTML = h; document.body.appendChild(d); }", CARDS)
        await pg.wait_for_timeout(2200)
        st = await pg.evaluate("window.__store.personal_projects")
        ok("the two Personal projects are learned, with clean names; the Classic link is not", st and sorted(v["name"] for v in st.values()) == ["AI Usage Meter", "Grok Usage Meter"] and set(st) == {GROK, AIUM} and all(v.get("org") == "O" for v in st.values()), st)
        await pg.click("#cut-projects-btn"); await pg.wait_for_timeout(400)
        r = await pg.evaluate(rows)
        ok("menu lists them with the rest (4)", sorted(x["name"] for x in r) == ["AI Usage Meter", "ChatGPT Usage Meter", "Grok Usage Meter", "SHub MCP"], r)
        if shots: await pg.locator("#cut-projects-pop").screenshot(path=str(shots/"personal-projects-menu.png"))
        await pg.keyboard.type("grok"); await pg.wait_for_timeout(300)
        r = await pg.evaluate(rows)
        ok("searching 'grok' finds it, linked to /code/project/<id>", len(r) == 1 and r[0]["name"] == "Grok Usage Meter" and r[0]["href"] == "https://claude.ai/code/project/" + GROK and r[0]["x"], r)
        if shots: await pg.locator("#cut-projects-pop").screenshot(path=str(shots/"personal-projects-search.png"))
        # 3. x takes a learned project off the list, and it stays off
        await pg.locator("#cut-projects-pop .cut-proj-forget").click(force=True); await pg.wait_for_timeout(300)
        r = await pg.evaluate(rows); st = await pg.evaluate("window.__store.personal_projects")
        ok("x removes it (menu stays open)", r == [] and st[GROK].get("gone") is True and not st[AIUM].get("gone") and await pg.locator("#cut-projects-pop").count() == 1, [r, st])
        await pg.evaluate("document.body.appendChild(document.createElement('i'))"); await pg.wait_for_timeout(2200)
        await pg.keyboard.press("Escape"); await pg.click("#cut-projects-btn"); await pg.wait_for_timeout(400)
        r = await pg.evaluate(rows)
        ok("...and the link still on the page does not bring it back", "Grok Usage Meter" not in [x["name"] for x in r] and "AI Usage Meter" in [x["name"] for x in r], r)
        ok("no page errors", not pg.errs, pg.errs[:3])
        await pg.close()
        # 4. a later page load: learned projects are there without visiting the Projects page again;
        #    one learned on another account is not shown
        store = {"install_at": 1, "personal_projects": {GROK: {"name": "Grok Usage Meter", "at": 9e12, "org": "O", "sure": True}, "chan_other": {"name": "Other account project", "at": 5, "org": "OTHER"}}}
        pg = await boot(b, store)
        await pg.click("#cut-projects-btn"); await pg.wait_for_timeout(400)
        r = await pg.evaluate(rows)
        ok("next visit: Grok is listed at once, another account's is not", "Grok Usage Meter" in [x["name"] for x in r] and "Other account project" not in [x["name"] for x in r] and len(r) == 3, r)
        await pg.close()
        # 4b. a name stored wrongly by the earlier build (the icon glyph) is hidden, then corrected on the next sighting
        pg = await boot(b, {"install_at": 1, "personal_projects": {GROK: {"name": "\u25a4", "at": 5, "org": "O", "sure": True}}})
        await pg.click("#cut-projects-btn"); await pg.wait_for_timeout(400)
        r = await pg.evaluate(rows)
        ok("a glyph-only name from the earlier build is not shown", len(r) == 2, r)
        await pg.keyboard.press("Escape")
        await pg.evaluate("(h) => { const d = document.createElement('div'); d.innerHTML = h; document.body.appendChild(d); }", CARDS)
        await pg.wait_for_timeout(2200)
        await pg.click("#cut-projects-btn"); await pg.wait_for_timeout(300); await pg.keyboard.type("grok"); await pg.wait_for_timeout(300)
        r = await pg.evaluate(rows)
        ok("...and is corrected to 'Grok Usage Meter' when claude.ai shows the project again", len(r) == 1 and r[0]["name"] == "Grok Usage Meter", r)
        await pg.close()
        # 5. on a Personal project's own page (e.g. just created): learned from the address and tab title, counts as Recent
        pg = await boot(b, {"install_at": 1}, path="/code/project/chan_01NewOne")
        await pg.evaluate("document.title = 'Launch plan - Claude'; document.body.appendChild(document.createElement('i'))")
        await pg.wait_for_timeout(2200)
        st = await pg.evaluate("({p: window.__store.personal_projects, r: window.__store.projects_recent || window.__store.proj_recent || null, keys: Object.keys(window.__store)})")
        ok("the project you are on is learned by name", st["p"] and st["p"].get("chan_01NewOne", {}).get("name") == "Launch plan", st)
        recent_key = [k for k in st["keys"] if "recent" in k.lower()]
        rec = await pg.evaluate("(k) => window.__store[k]", recent_key[0]) if recent_key else None
        ok("...and counts as Recent", bool(rec and "chan_01NewOne" in rec), [recent_key, rec])
        await pg.close(); await b.close()
    print("\nRESULT: " + ("FAIL (%d)" % fails if fails else "PASS - Personal projects"))
    sys.exit(1 if fails else 0)
asyncio.run(main())
