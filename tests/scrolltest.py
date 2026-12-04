import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1]); page = sys.argv[2]
exec(open('run.py').read().split('async def main')[0].split('STUB = ')[0])  # imports only
STUB = open('run.py').read().split('STUB = r"""')[1].split('"""')[0]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':600,'height':700})
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script(STUB)
        html = pathlib.Path(page).read_text()
        await pg.route("https://claude.ai/chat/a", lambda r: r.fulfill(body=html, content_type="text/html"))
        await pg.goto("https://claude.ai/chat/a")
        await pg.add_style_tag(content=(ext/'overlay.css').read_text())
        for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
            await pg.add_script_tag(content=(ext/f).read_text())
        await pg.wait_for_timeout(2500)
        margins, tops = [], []
        for i in range(24):
            await pg.mouse.move(300, 300); await pg.mouse.wheel(0, -90 if i < 12 else 90)
            await pg.wait_for_timeout(180)
            # nudge a DOM change, like streaming text, so the meter re-checks
            await pg.evaluate("document.querySelector('#scroller > div').appendChild(document.createElement('span'))")
            await pg.wait_for_timeout(520)
            m = await pg.evaluate("""() => { const o=document.getElementById('claude-usage-overlay'); const s=o.querySelector('.cut-strip').getBoundingClientRect();
                const d=document.getElementById('disc'); const ov = d ? (s.bottom > d.getBoundingClientRect().top && s.top < d.getBoundingClientRect().bottom) : false;
                return [o.style.marginBottom || '0', Math.round(s.top), ov] }""")
            margins.append(m[0]); tops.append(m[1])
            if m[2]: margins[-1] += '!OVERLAP'
        print(f"{ext.name:22} {page:20} margins seen: {sorted(set(margins))}  strip-top range: {min(tops)}-{max(tops)}  errors: {errs[:2]}")
        await b.close()
asyncio.run(main())
