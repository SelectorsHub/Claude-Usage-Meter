import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1]); page = sys.argv[2]
STUB = open('run.py').read().split('STUB = r"""')[1].split('"""')[0].replace("settings: { stripFields:{}", "settings: { projectsButton:true, chatSearch:true, stripFields:{}")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':1300,'height':520}, color_scheme='dark')
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script(STUB)
        html = pathlib.Path(page).read_text()
        await pg.route("https://claude.ai/new", lambda r: r.fulfill(body=html, content_type="text/html"))
        await pg.goto("https://claude.ai/new")
        await pg.add_style_tag(content=(ext/'overlay.css').read_text())
        for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
            await pg.add_script_tag(content=(ext/f).read_text())
        await pg.wait_for_timeout(4000)
        r = await pg.evaluate("""() => { const b=document.getElementById('cut-projects-btn'); if(!b) return 'NO BUTTON';
          return 'row: ' + (b.parentElement.id||b.parentElement.tagName) + ' | next: ' + (b.nextElementSibling && b.nextElementSibling.textContent.trim()) + ' | visible: ' + (getComputedStyle(b).visibility) + ' | classes: ' + [...b.classList].filter(c=>c!=='cut-proj-btn'&&!c.startsWith('cut-theme')).join(' ') }""")
        print(f"{ext.name:20} {page:22} {r}  {errs[:2]}")
        if len(sys.argv) > 3: await pg.screenshot(path=sys.argv[3], clip={'x':150,'y':170,'width':1000,'height':300})
        await b.close()
asyncio.run(main())
