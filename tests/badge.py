import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1])
STUB = open('chip.py').read().split('STUB = r"""')[1].split('"""')[0]
async def shot(pg_, scheme, out):
    pass
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for scheme in ['dark','light']:
            pg = await b.new_page(viewport={'width':1300,'height':500}, color_scheme=scheme, device_scale_factor=3)
            await pg.add_init_script(STUB)
            html = pathlib.Path('real-newchat.html').read_text(encoding='utf-8')
            if scheme == 'light': html = html.replace('background:#1f1e1d;color:#ddd','background:#faf9f5;color:#333')
            def handler(route, _req=None, h=html):
                return route.fulfill(body=h, content_type="text/html; charset=utf-8")
            await pg.route("https://claude.ai/new", handler)
            await pg.goto("https://claude.ai/new")
            await pg.add_style_tag(content=(ext/'overlay.css').read_text())
            for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
                await pg.add_script_tag(content=(ext/f).read_text())
            await pg.wait_for_timeout(2500)
            r = await pg.evaluate("(() => { const b=document.getElementById('cut-projects-btn'); const g=b&&b.querySelector('.cut-proj-badge svg'); return b ? (g ? 'badge ok' : 'NO BADGE') : 'NO BUTTON' })()")
            box = await pg.evaluate("(() => { const r=document.getElementById('cut-projects-btn').getBoundingClientRect(); return [r.left, r.top, r.width, r.height] })()")
            await pg.screenshot(path=f'badge-{scheme}.png', clip={'x':box[0]-60,'y':box[1]-12,'width':box[2]+300,'height':box[3]+24})
            print(scheme, r)
            await pg.close()
        await b.close()
asyncio.run(main())
