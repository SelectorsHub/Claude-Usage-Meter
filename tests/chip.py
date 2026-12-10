import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1]); path = sys.argv[2] if len(sys.argv) > 2 else "/new"
STUB = r"""
(() => {
  const ev = () => ({ addListener(){}, removeListener(){}, hasListener(){return false} });
  const H = 3600e3, now = Date.now();
  const projects = [{uuid:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",name:"ChatGPT Usage Meter"},{uuid:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",name:"SHub MCP"}];
  const chats = [["Chat history search feature",360],["AI usage meter promotion",500],["ChatGPT Usage Meter promotion",800],["ChatGPT usage meter tool",880],["Pricing page copy",1000],["Old one",1500]]
     .map(([name,h],i)=>({uuid:"c000000"+i+"-0000-4000-8000-000000000000",name,updatedAt:now-h*H}));
  window.__asked=[];
  const state = { usage:{orgId:'O',session:{percent:9,resetsAt:now+2.5*H},weekly:{percent:2,resetsAt:now+6*86400e3},updatedAt:now},
                  settings:{stripFields:{},sessionThresholds:[],weeklyThresholds:[],chatSearch:true,projectsButton:true}, installedAt: now };
  window.chrome = { runtime:{ id:'x', lastError:null, getURL:p=>p, getManifest:()=>({version:'1.6.1'}), onMessage:ev(),
      sendMessage:(m,cb)=>{ window.__asked.push(m.type+(m.projectUuid?':'+m.projectUuid.slice(0,4):''));
        const r = m.type==='get-state'?state : m.type==='get-projects'?{ok:true,projects}
                : m.type==='get-project-conversations'?{ok:true,conversations:m.projectUuid.startsWith('aaaa')?chats:[]} : {ok:true};
        if (typeof cb==='function'){ setTimeout(()=>cb(r),30); return; } return Promise.resolve(r); },
      connect:()=>({onMessage:ev(),onDisconnect:ev(),postMessage(){},disconnect(){}}) },
    storage:{ local:{ get:(k,cb)=>{ if(typeof cb==='function'){cb({});return;} return Promise.resolve({}); }, set:(o,cb)=>{if(cb)cb();return Promise.resolve();}, remove:(k,cb)=>{if(cb)cb();return Promise.resolve();} }, onChanged:ev() },
    i18n:{ getUILanguage:()=>'en', getMessage:()=>'' } };
})();
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':1300,'height':760}, color_scheme='dark')
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script(STUB)
        html = pathlib.Path('chip.html').read_text(encoding='utf-8')
        await pg.route("https://claude.ai" + path, lambda r: r.fulfill(body=html, content_type="text/html; charset=utf-8"))
        await pg.goto("https://claude.ai" + path)
        await pg.add_style_tag(content=(ext/'overlay.css').read_text())
        for f in ["i18n/strings/en.js","i18n/i18n.js","content-script.js"]:
            await pg.add_script_tag(content=(ext/f).read_text())
        state = lambda: pg.evaluate("""() => { const b=document.getElementById('cut-chip-recents'); if(!b) return 'no list';
           return [...b.querySelectorAll('.cut-cr-head span, .cut-cr-name, .cut-cr-note')].map(e=>e.textContent).join(' | ') }""")
        await pg.wait_for_timeout(2500)
        print(path, 'before picking :', await state())
        await pg.evaluate("pickProject('ChatGPT Usage Meter')"); await pg.wait_for_timeout(1500)
        print(path, 'chip picked    :', await state())
        if path == "/new": await pg.screenshot(path='chip-after.png', clip={'x':150,'y':150,'width':1000,'height':600})
        await pg.evaluate("pickProject('SHub MCP')"); await pg.wait_for_timeout(1500)
        print(path, 'other project  :', await state())
        await pg.evaluate("clearProject()"); await pg.wait_for_timeout(1500)
        print(path, 'chip cleared   :', await state())
        print('errors:', errs[:3]); await b.close()
asyncio.run(main())
