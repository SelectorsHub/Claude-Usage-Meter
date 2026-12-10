import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1]); page = sys.argv[2]; shot = sys.argv[3] if len(sys.argv) > 3 else None
STUB = open('chip.py').read().split('STUB = r"""')[1].split('"""')[0]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':1300,'height':760}, color_scheme='dark')
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script(STUB)
        html = pathlib.Path(page).read_text(encoding='utf-8')
        await pg.route("https://claude.ai/new", lambda r: r.fulfill(body=html, content_type="text/html; charset=utf-8"))
        await pg.goto("https://claude.ai/new")
        await pg.add_style_tag(content=(ext/'overlay.css').read_text())
        for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
            await pg.add_script_tag(content=(ext/f).read_text())
        await pg.wait_for_timeout(3000)
        r = await pg.evaluate("""() => { const b=document.getElementById('cut-projects-btn'); if(!b) return 'NO BUTTON';
          const r=b.getBoundingClientRect(); const clipped = !document.elementsFromPoint(r.left+r.width/2, r.top+r.height/2).includes(b);
          return 'beside: ' + (b.nextElementSibling ? 'before "'+b.nextElementSibling.innerText.trim()+'"' : 'after "'+(b.previousElementSibling&&b.previousElementSibling.innerText.trim())+'"') + ' | on screen: ' + (clipped ? 'NO (clipped)' : 'yes') }""")
        print(f"{ext.name:20} {page:22} {r}  {errs[:2]}")
        if shot:
            if 'real' in page:
                await pg.evaluate("pickProject('ChatGPT Usage Meter')"); await pg.wait_for_timeout(1500)
            await pg.screenshot(path=shot, clip={'x':150,'y':150,'width':1000,'height':560})
        await b.close()
asyncio.run(main())
