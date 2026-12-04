import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1])
STUB = r"""
(() => {
  const ev = () => ({ addListener(){}, removeListener(){}, hasListener(){return false} });
  const H = 3600e3, now = Date.now();
  const chats = [
    ["Claude usage meter comparison", 0.3], ["Free plan usage not showing on Edge", 20], ["v1.5.7 reset alert", 70],
    ["Firefox port lint warnings", 200], ["Landing page hero buttons", 400], ["Store listing translations", 900]
  ].map(([name,h],i)=>({ uuid: "c0000000-0000-4000-8000-00000000000"+i, name, updatedAt: now-h*H }));
  window.__asked = [];
  const state = { usage:{orgId:'O',session:{percent:42,resetsAt:now+H},weekly:{percent:10,resetsAt:now+86400e3},updatedAt:now},
                  settings:{stripFields:{},sessionThresholds:[],weeklyThresholds:[],chatSearch:true,projectsButton:false}, installedAt: now };
  window.chrome = {
    runtime:{ id:'x', lastError:null, getURL:p=>p, getManifest:()=>({version:'1.6.0'}), onMessage:ev(),
      sendMessage:(m,cb)=>{ window.__asked.push(m.type + (m.projectUuid ? ":"+m.projectUuid : ""));
        const r = m.type==='get-state' ? state : m.type==='get-project-conversations' ? {ok:true,conversations:chats,source:'project'} : {ok:true};
        if (typeof cb==='function') { setTimeout(()=>cb(r),30); return; } return Promise.resolve(r); },
      connect:()=>({onMessage:ev(),onDisconnect:ev(),postMessage(){},disconnect(){}}) },
    storage:{ local:{ get:(k,cb)=>{ if(typeof cb==='function'){cb({});return;} return Promise.resolve({}); }, set:(o,cb)=>{if(cb)cb();return Promise.resolve();}, remove:(k,cb)=>{if(cb)cb();return Promise.resolve();} }, onChanged:ev() },
    i18n:{ getUILanguage:()=>'en', getMessage:()=>'' }
  };
})();
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':1100,'height':700}, color_scheme='dark')
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script(STUB)
        html = pathlib.Path('project.html').read_text()
        await pg.route("https://claude.ai/chat/c0000000-0000-4000-8000-000000000000", lambda r: r.fulfill(body=html, content_type="text/html"))
        await pg.goto("https://claude.ai/chat/c0000000-0000-4000-8000-000000000000")
        await pg.add_style_tag(content=(ext/'overlay.css').read_text())
        for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
            await pg.add_script_tag(content=(ext/f).read_text())
        await pg.wait_for_timeout(2500)
        where = await pg.evaluate("""() => { const b = document.getElementById('cut-proj-search'); if (!b) return 'NO BUTTON';
            return (b.closest('nav') ? 'in SIDEBAR' : 'in header') + ', before: ' + (b.nextElementSibling && b.nextElementSibling.textContent) + ' | title: ' + b.title }""")
        print('button:', where)
        await pg.click('#cut-proj-search'); await pg.wait_for_timeout(400)
        print('asked:', await pg.evaluate("window.__asked.filter(x=>x.startsWith('get-project'))"))
        print('rows (empty query):', await pg.evaluate("[...document.querySelectorAll('#cut-proj-search-pop .cut-cs-name')].map(e=>e.textContent)"))
        await pg.screenshot(path='proj-open.png')
        await pg.keyboard.type('free'); await pg.wait_for_timeout(400)
        print('rows ("free"):', await pg.evaluate("[...document.querySelectorAll('#cut-proj-search-pop .cut-cs-name')].map(e=>e.textContent)"))
        await pg.screenshot(path='proj-typed.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        print('closed on Esc:', await pg.evaluate("!document.getElementById('cut-proj-search-pop')"))
        print('errors:', errs[:3]); await b.close()
asyncio.run(main())
