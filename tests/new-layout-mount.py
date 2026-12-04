import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1]); variant = sys.argv[2]
STUB = r"""
(() => {
  const ev = () => ({ addListener(){}, removeListener(){}, hasListener(){return false} });
  const store = {};
  const state = { usage: { orgId:'O', session:{percent:42,resetsAt:Date.now()+3600e3}, weekly:{percent:10,resetsAt:Date.now()+86400e3}, updatedAt:Date.now() },
                  settings: { stripFields:{}, sessionThresholds:[], weeklyThresholds:[] }, installedAt: Date.now() };
  window.chrome = {
    runtime: { id:'x', lastError:null, getURL:p=>p, getManifest:()=>({version:'1.5.8'}), onMessage: ev(),
      sendMessage: (m, cb) => { const r = m && m.type==='get-state' ? state : {ok:true}; if (typeof cb==='function') { setTimeout(()=>cb(r)); return; } return Promise.resolve(r); },
      connect: () => ({ onMessage: ev(), onDisconnect: ev(), postMessage(){}, disconnect(){} }) },
    storage: { local: { get:(k,cb)=>{ if(typeof cb==='function'){cb({});return;} return Promise.resolve({}); }, set:(o,cb)=>{ if(cb)cb(); return Promise.resolve(); }, remove:(k,cb)=>{if(cb)cb();return Promise.resolve();} }, onChanged: ev() },
    i18n: { getUILanguage: ()=>'en', getMessage: ()=>'' }
  };
})();
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page()
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script(STUB)
        html = pathlib.Path('page.html').read_text()
        if variant == 'oldonly': html = html.replace('style="visibility:hidden;position:absolute;inset:0"','').replace('<div id="new">','<div id="new" hidden>')
        await pg.route("https://claude.ai/chat/a", lambda r: r.fulfill(body=html, content_type="text/html"))
        await pg.goto("https://claude.ai/chat/a")
        for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
            if (ext/f).exists(): await pg.add_script_tag(content=(ext/f).read_text())
        await pg.wait_for_timeout(2500)
        r = await pg.evaluate("""() => { const o = document.getElementById('claude-usage-overlay');
            if (!o) return 'NOT MOUNTED';
            return (o.closest('#old') ? 'OLD(hidden) page' : o.closest('#new') ? 'NEW(visible) page' : 'elsewhere') + ' | next sibling: ' + (o.nextElementSibling && o.nextElementSibling.id) }""")
        print(variant, ext.name, '->', r); print('errors:', errs[:3])
        await b.close()
asyncio.run(main())
