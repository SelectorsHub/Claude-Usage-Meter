# v1.6.6: the chat tools on claude.ai - every tab open, nothing limited.
# Usage (from tests/): python3 chat-tools.py <path-to-extension-folder> [shot-dir]
import asyncio, pathlib, sys, json, mimetypes
from playwright.async_api import async_playwright
ext = pathlib.Path(sys.argv[1]).resolve(); shots = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
CHAT = "11111111-2222-4333-8444-555555555555"
STUB = r"""
(() => {
  const now = Date.now(), H = 3600e3, listeners = [];
  window.__store = Object.assign({ install_at: 1700000000000 }, window.__seed || {});
  window.__sent = [];
  const state = { usage:{orgId:'O',session:{percent:9,resetsAt:now+2.5*H},weekly:{percent:2,resetsAt:now+6*86400e3},updatedAt:now},
                  settings:{stripFields:{},sessionThresholds:[],weeklyThresholds:[],chatSearch:true,projectsButton:true,chatTools:true}, installedAt: now };
  const pick = (k) => { const ks = typeof k==='string'?[k]:Array.isArray(k)?k:Object.keys(k||{}); const o={}; for (const x of ks) if (x in window.__store) o[x]=JSON.parse(JSON.stringify(window.__store[x])); return o; };
  const put = (o) => { const ch={}; for (const k in o) { ch[k]={oldValue:window.__store[k],newValue:o[k]}; window.__store[k]=JSON.parse(JSON.stringify(o[k])); } for (const f of listeners) f(ch,'local'); };
  window.__put = put;
  const ev = () => ({ addListener(){}, removeListener(){}, hasListener(){return false} });
  window.chrome = { runtime:{ id:'x', lastError:null, getURL:p=>'https://claude.ai/__ext/'+p, getManifest:()=>({version:'1.6.6'}), onMessage:ev(),
      sendMessage:(m,cb)=>{ window.__sent.push(m);
        const r = m.type==='get-state'?state : m.type==='get-projects'?{ok:true,projects:[]} : {ok:true};
        if (typeof cb==='function'){ setTimeout(()=>cb(r),20); return; } return Promise.resolve(r); },
      connect:()=>({onMessage:ev(),onDisconnect:ev(),postMessage(){},disconnect(){}}) },
    storage:{ local:{ get:(k,cb)=>{ const o=pick(k); if(typeof cb==='function'){cb(o);return;} return Promise.resolve(o); },
                      set:(o,cb)=>{ put(o); if(cb)cb(); return Promise.resolve(); }, remove:(k,cb)=>{ if(cb)cb(); return Promise.resolve(); } },
              onChanged:{ addListener:(f)=>listeners.push(f), removeListener(){}, hasListener(){return false} } },
    i18n:{ getUILanguage:()=>'en', getMessage:()=>'' } };
})();
"""
CONV = { "name": "Quarterly plan", "current_leaf_message_uuid": "m2", "chat_messages": [
  { "uuid": "m1", "parent_message_uuid": None, "sender": "human", "text": "Draft the Q3 plan" },
  { "uuid": "m2", "parent_message_uuid": "m1", "sender": "assistant", "text": "## Q3 plan\n\n- Ship **chat tools**\n- Keep it free" } ] }
fails = 0
def ok(name, cond, extra=None):
    global fails
    if not cond: fails += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  " + json.dumps(extra, default=str)[:300]))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width':1300,'height':800}, color_scheme='dark', device_scale_factor=2, accept_downloads=True)
        pg = await ctx.new_page()
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        seed = { "chat_tools_pins": [{"id":"p%d"%i,"site":"claude","url":"https://claude.ai/chat/other","title":"Older chat","text":"Pinned text %d"%i,"at":1700000000000+i} for i in range(7)],
                 "chat_tools_chats": [{"id":"c%d"%i,"site":"claude","url":"https://claude.ai/chat/0000000%d-0000-4000-8000-000000000000"%i,"title":"Saved chat %d"%i,"at":1700000000000+i} for i in range(8)] }
        await pg.add_init_script("window.__seed=" + json.dumps(seed) + ";\n" + STUB)
        html = pathlib.Path('real-newchat.html').read_text(encoding='utf-8')
        async def page(route, _r=None): await route.fulfill(body=html, content_type="text/html; charset=utf-8")
        async def extfile(route, _r=None):
            f = ext / route.request.url.split("/__ext/")[1].split("?")[0]
            if not f.exists(): return await route.fulfill(status=404, body="")
            await route.fulfill(body=f.read_bytes(), content_type=mimetypes.guess_type(f.name)[0] or "application/octet-stream")
        async def api(route, _r=None):
            u = route.request.url
            if u.endswith("/api/organizations"): return await route.fulfill(json=[{"uuid": "O"}])
            if "/chat_conversations/" + CHAT in u: return await route.fulfill(json=CONV)
            await route.fulfill(status=404, json={})
        await pg.route("https://claude.ai/chat/" + CHAT, page); await pg.route("**/__ext/**", extfile); await pg.route("https://claude.ai/api/**", api)
        await pg.goto("https://claude.ai/chat/" + CHAT)
        await pg.evaluate("""() => { const m = document.querySelector('main') || document.body; const w = document.createElement('div');
            w.innerHTML = '<div data-testid="user-message" style="margin:20px 80px;text-align:right">Draft the Q3 plan</div><div class="font-claude-response" style="margin:20px 80px"><h2>Q3 plan</h2><ul><li>Ship <strong>chat tools</strong></li><li>Keep it free</li></ul></div>';
            m.prepend(w); document.title = 'Quarterly plan - Claude'; }""")
        await pg.add_style_tag(content=(ext/'overlay.css').read_text())
        man = json.loads((ext/'manifest.json').read_text())
        scripts = [s for s in man["content_scripts"][0]["js"] if "strings/" not in s or s.endswith("en.js")]
        ok("manifest loads chat-tools.js right after content-script.js", scripts[-2:] == ["content-script.js", "chat-tools/chat-tools.js"], scripts[-3:])
        for f in scripts: await pg.add_script_tag(content=(ext/f).read_text())
        await pg.wait_for_timeout(2500)

        H = "#cum-chat-tools-host"
        ok("launcher is on the page, the meter's strip too", await pg.locator(H + " .launch").is_visible() and await pg.locator('[data-cut="session"]').count() > 0)
        await pg.locator(H + " .launch").click()
        tabs = await pg.locator(H + " .tab").all_inner_texts()
        ok("panel opens with four tabs", tabs == ["Prompts", "Pinned replies", "Saved chats link", "Export"], tabs)
        head = await pg.locator(H + " .head").inner_text()
        ok("header says Claude Usage Meter, no plan chip", "Claude Usage Meter" in head and await pg.locator(H + " .plan").count() == 0, head)

        # ---- prompts: 15, well past AI Usage Meter's free cap of 10
        for i in range(15):
            await pg.locator(H + " .btn.primary", has_text="New prompt").click()
            await pg.locator(H + " textarea").fill("Prompt number %d: summarise this as bullet points" % (i + 1))
            await pg.locator(H + " .btn.primary", has_text="Save prompt").click()
        n = await pg.evaluate("window.__store.chat_tools_prompts.length")
        ok("15 prompts saved, none refused", n == 15 and await pg.locator(H + " .list .item").count() == 15, n)
        if shots: await pg.locator(H + " .panel").screenshot(path=str(shots/"chat-tools-prompts.png"))
        await pg.locator(H + " .list .item .main").first.click()
        typed = await pg.evaluate("""() => { const c = document.querySelector('div.ProseMirror[contenteditable="true"], [contenteditable="true"]'); return c ? c.innerText : null; }""")
        ok("clicking a prompt puts it in the chat box", typed is not None and "Prompt number 15" in typed, typed)

        # ---- pins: 7 already there, add the 8th and 9th (old free cap: 5)
        await pg.locator(H + " .launch").click(); await pg.locator(H + " .tab", has_text="Pinned replies").click()
        await pg.locator(H + " .btn", has_text="Pin last reply").click()
        pins = await pg.evaluate("window.__store.chat_tools_pins")
        ok("8th pin saved", len(pins) == 8 and "Q3 plan" in pins[0]["text"], [len(pins), pins[0]["text"][:40]])
        if shots: await pg.locator(H + " .panel").screenshot(path=str(shots/"chat-tools-pins.png"))

        # ---- saved chat links: 8 there, add this chat
        await pg.locator(H + " .tab", has_text="Saved chats link").click()
        await pg.locator(H + " .btn.primary", has_text="Save this chat link").click()
        chats = await pg.evaluate("window.__store.chat_tools_chats")
        ok("9th chat link saved, with the chat's title", len(chats) == 9 and chats[0]["title"] == "Quarterly plan" and chats[0]["url"].endswith(CHAT), chats[0])

        # ---- export: all four formats, no "Pro"
        await pg.locator(H + " .tab", has_text="Export").click()
        opts = await pg.locator(H + " .opt b").all_inner_texts()
        ok("four export formats, none locked", opts == ["Markdown", "PDF", "Plain text", "Copy as Markdown"] and await pg.locator(H + " .opt.locked, " + H + " .opt .pro").count() == 0, opts)
        if shots: await pg.locator(H + " .panel").screenshot(path=str(shots/"chat-tools-export.png"))
        async with pg.expect_download() as dl:
            await pg.locator(H + " .opt", has_text="Markdown").first.click()
        d = await dl.value; text = pathlib.Path(await d.path()).read_text(encoding="utf-8")
        ok("Markdown file: name, both messages (read from claude.ai's API), our name", d.suggested_filename == "Quarterly plan.md" and "Draft the Q3 plan" in text and "- Ship **chat tools**" in text and "Claude Usage Meter" in text and "AI Usage Meter" not in text, [d.suggested_filename, text[:200]])
        await pg.wait_for_timeout(300)
        await pg.locator(H + " .opt", has_text="PDF").click(); await pg.wait_for_timeout(400)
        sent = await pg.evaluate("window.__sent.filter(m => m.type === 'chat-tools-export')")
        ok("PDF asks the background for the print view", len(sent) == 1 and len(sent[0]["doc"]["messages"]) == 2 and sent[0]["doc"]["title"] == "Quarterly plan", sent)

        # ---- nothing about plans anywhere
        await pg.locator(H + " .tab", has_text="Prompts").click()
        alltext = await pg.evaluate("""() => document.querySelector('#cum-chat-tools-host').shadowRoot.textContent.replace(/[^{}]*\\{[^}]*\\}/g, ' ')""")
        bad = [w for w in ["Free plan", "Pro plan", "Go unlimited", "trial", "AI Usage Meter", "upgrade", "ChatGPT", "Gemini"] if w.lower() in alltext.lower()]
        ok("no plan, limit or other-site wording left", not bad, bad)

        # ---- the Save prompt button on the chat box has its own switch
        await pg.locator(H + " .x").click()
        QB = H + " .qb.in-box"
        ok("text in the chat box shows the Save prompt button", await pg.locator(QB).is_visible())
        # its messages must not land on the usage strip, which sits right above the chat box
        hit = """(sel) => { const h = document.querySelector('#cum-chat-tools-host').shadowRoot; const t = h.querySelector(sel).getBoundingClientRect();
            const s = document.getElementById('claude-usage-overlay').getBoundingClientRect(); const b = h.querySelector('.qb.in-box').getBoundingClientRect();
            return { overlap: !(t.right <= s.left || t.left >= s.right || t.bottom <= s.top || t.top >= s.bottom), gap: Math.round(s.top - t.bottom), w: Math.round(t.width),
                     overStripX: b.right > s.left && b.left < s.right, bg: getComputedStyle(h.querySelector(sel)).backgroundImage + ' ' + getComputedStyle(h.querySelector(sel)).backgroundColor } }"""
        await pg.locator(QB).click(); await pg.wait_for_timeout(250)
        r1 = await pg.evaluate(hit, ".qtoast")
        ok("the 'saved' message sits clear above the usage strip, on a solid background", r1["overStripX"] and r1["w"] > 40 and not r1["overlap"] and 0 <= r1["gap"] <= 12 and "rgb(" in r1["bg"] and "rgba(0, 0, 0, 0)" not in r1["bg"].split(") ")[-1], r1)
        if shots: await pg.screenshot(path=str(shots/"toast-clear.png"), clip={"x": 620, "y": 250, "width": 520, "height": 190})
        await pg.locator(QB).click(); await pg.wait_for_timeout(250)
        txt = await pg.locator(H + " .qtoast").inner_text(); r1 = await pg.evaluate(hit, ".qtoast")
        ok("'Already in your saved prompts' too", "Already" in txt and not r1["overlap"], [txt, r1])
        await pg.wait_for_timeout(2400); await pg.locator(QB).hover(); await pg.wait_for_timeout(250)
        r2 = await pg.evaluate(hit, ".qb.in-box .qtip")
        ok("the button's hover tip is lifted over the strip as well", r2["w"] > 40 and not r2["overlap"], r2)
        await pg.mouse.move(5, 5)
        await pg.evaluate("window.__put({ settings: { chatTools: true, chatToolsSavePrompt: false } })"); await pg.wait_for_timeout(200)
        ok("its switch off: that button goes, the launcher stays", not await pg.locator(QB).is_visible() and await pg.locator(H + " .launch").is_visible())
        await pg.evaluate("window.dispatchEvent(new Event('resize'))"); await pg.wait_for_timeout(300)
        ok("...and stays gone as the page moves", not await pg.locator(QB).is_visible())
        await pg.evaluate("window.__put({ settings: { chatTools: true, chatToolsSavePrompt: true } })"); await pg.wait_for_timeout(200)
        ok("switch back on: the button returns", await pg.locator(QB).is_visible())
        await pg.locator(H + " .launch").click()

        # ---- on / off, and "Try it"
        await pg.evaluate("window.__put({ settings: { chatTools: false } })")
        ok("switch off: launcher and panel gone", not await pg.locator(H + " .launch").is_visible() and not await pg.locator(H + " .panel").is_visible())
        await pg.evaluate("window.__put({ settings: { chatTools: true } })")
        ok("switch on: launcher back, panel closed", await pg.locator(H + " .launch").is_visible() and not await pg.locator(H + " .panel").is_visible())
        await pg.evaluate("document.dispatchEvent(new CustomEvent('cut-chat-tools-open'))")
        ok("What's new 'Try it' opens the panel", await pg.locator(H + " .panel").is_visible())
        if shots: await pg.screenshot(path=str(shots/"chat-tools-page.png"))
        ok("no page errors", not errs, errs[:3])

        # ---- print view page
        pv = await ctx.new_page(); perr=[]; pv.on("pageerror", lambda e: perr.append(str(e)))
        doc = { "title": "Quarterly plan", "site": "Claude", "url": "https://claude.ai/chat/" + CHAT, "at": 1766000000000, "markdown": "# Quarterly plan\n",
                "messages": [{"role":"user","md":"Draft the Q3 plan"},{"role":"assistant","md":"## Q3 plan\n\n- Ship **chat tools**\n- Keep it free\n\n```js\nconst free = true;\n```\n\n| Tab | Limit |\n| --- | --- |\n| Prompts | none |"}] }
        await pv.add_init_script("window.__seed=" + json.dumps({"chat_tools_export:k1": doc}) + ";\n" + STUB)
        await pv.route("**/__ext/**", extfile)
        await pv.goto("https://claude.ai/__ext/chat-tools/export.html#k1"); await pv.wait_for_timeout(500)
        t = await pv.locator("#doc").inner_text()
        ok("print view shows the chat (headings, list, code, table)", "Quarterly plan" in t and "Ship chat tools" in t and await pv.locator("#doc pre code").count() == 1 and await pv.locator("#doc table td").count() == 2 and not perr, [t[:120], perr])
        ok("print view carries our name", "Claude Usage Meter" in await pv.locator(".bar").inner_text())
        if shots: await pv.screenshot(path=str(shots/"chat-tools-print-view.png"))
        await b.close()
    print("\nRESULT: " + ("FAIL (%d)" % fails if fails else "PASS - chat tools"))
    sys.exit(1 if fails else 0)
asyncio.run(main())
