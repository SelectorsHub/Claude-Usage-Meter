import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1]); page = sys.argv[2]; width = int(sys.argv[3])
STUB = open('run.py').read().split('STUB = r"""')[1].split('"""')[0].replace("settings: { stripFields:{}", "settings: { projectsButton:true, chatSearch:true, stripFields:{}")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':width,'height':500}, color_scheme='dark')
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script(STUB)
        html = pathlib.Path(page).read_text()
        await pg.route("https://claude.ai/chat/a", lambda r: r.fulfill(body=html, content_type="text/html"))
        await pg.goto("https://claude.ai/chat/a")
        await pg.add_style_tag(content=(ext/'overlay.css').read_text())
        for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
            await pg.add_script_tag(content=(ext/f).read_text())
        await pg.wait_for_timeout(5000)
        r = await pg.evaluate("""() => { const b=document.getElementById('cut-projects-btn'); if(!b) return 'NO BUTTON';
            const br=b.getBoundingClientRect(); const d=document.getElementById('disc');
            let ov='-'; if (d) { const r=document.createRange(); r.selectNodeContents(d); const t=r.getBoundingClientRect(); ov = (br.right>t.left && br.left<t.right && getComputedStyle(b).visibility!=='hidden') ? 'YES' : 'no'; }
            return 'x '+Math.round(br.left)+'-'+Math.round(br.right)+' | classes: '+[...b.classList].filter(c=>c!=='cut-proj-btn'&&!c.startsWith('cut-theme')).join(' ')+' | overlaps disclaimer: '+ov }""")
        print(f"{ext.name:20} {page:22} {r}  {errs[:2]}")
        await pg.screenshot(path=page.replace('.html','')+'-'+ext.name+'.png', clip={'x':0,'y':380,'width':width,'height':120})
        await b.close()
asyncio.run(main())
