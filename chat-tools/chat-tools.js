// chat-tools/chat-tools.js - Claude Usage Meter chat tools (v1.6.6): saved prompts,
// pinned replies, saved chat links and chat export.
//
// Brought over from Claude Usage Meter's tools/tools.js (v1.2.0), for claude.ai
// only and with NO plans and no limits: every tab is open to everyone, with
// as many prompts, pins and saved chat links as they like, and every export
// format. It adds a small launcher button at the right edge of the page; the
// button opens a panel with four tabs:
//
//   Prompts           save prompts once, insert them into the chat box with a click
//   Pinned replies    pin a piece of a reply (select it, then "Pin selection") or
//                     a whole reply, and jump back to it later
//   Saved chats link  keep links to the chats you come back to
//   Export            download the open chat as Markdown or text, copy it, or
//                     open a clean print view to save as PDF
//
// Everything is kept in this browser (chrome.storage.local, keys chat_tools_*).
// Nothing is sent anywhere. The chat is read from claude.ai's own API when
// possible and from the page otherwise.
//
// On / off: settings.chatTools (gear menu "Chat tools button", and the
// settings page). The panel's wording is English only for now, as it is in
// Claude Usage Meter.
//
// Runs in the same content-script entry as content-script.js, after it. All of
// it lives in one closed-off function and its own shadow root, so nothing here
// touches the meter.
(function () {
  "use strict";
  if (window.__cumChatTools) return;
  window.__cumChatTools = true;


  const K_PROMPTS = "chat_tools_prompts", K_PINS = "chat_tools_pins", K_UI = "chat_tools_ui", K_JUMP = "chat_tools_jump",
    K_STATE = "settings", K_CHATS = "chat_tools_chats";

  // ---------------------------------------------------------------- sites
  const HOST = location.hostname;
  const SITE = ({
    "claude.ai": {
      id: "claude", name: "Claude",
      composer: ['div.ProseMirror[contenteditable="true"]', 'fieldset [contenteditable="true"]', '[contenteditable="true"]'],
      chatId: () => (location.pathname.match(/\/chat\/([0-9a-f-]{36})/i) || [])[1] || null,
      turns: () => (document.querySelector('article[aria-label^="Message "]')
        ? domTurns('article[aria-label^="Message "]', (el) => (el.querySelector('[data-testid="user-message"]') || /^you said/i.test((el.querySelector("h1,h2,h3,h4,h5,h6") || {}).textContent || "") ? "user" : "assistant"),
          (el) => claudeArticleContent(el))
        : domTurns('[data-testid="user-message"], .font-claude-response, .font-claude-message',
          (el) => (el.matches('[data-testid="user-message"]') ? "user" : "assistant"))),
      api: claudeChat
    },
  })[HOST];
  if (!SITE) return;

  // ---------------------------------------------------------------- small helpers
  const store = {
    get: (key, fallback) => chrome.storage.local.get(key).then((r) => (r && r[key] !== undefined ? r[key] : fallback), () => fallback),
    set: (key, value) => chrome.storage.local.set({ [key]: value }).catch(() => { saveFailed(); })
  };
  // Nothing is capped here, but the browser caps what an extension may keep (10 MB in Chrome).
  // If a save is refused, say so instead of letting it look saved.
  function saveFailed() {
    try { toast(launch, "Could not save: the browser's storage for this extension is full. Remove a few pins or prompts.", true); } catch (_) {}
  }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const squash = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function el(tag, props, children) {
    const n = document.createElement(tag);
    if (props) for (const k of Object.keys(props)) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].concat(children || [])) if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    return n;
  }
  function icon(paths, size) {
    const NS = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size || 16); s.setAttribute("height", size || 16);
    s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "2");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true");
    for (const d of [].concat(paths)) { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.appendChild(p); }
    return s;
  }
  const I = {
    tools: ["M4 6h16", "M4 12h10", "M4 18h7", "M17 15l3 3-3 3"],
    prompt: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"],
    pin: ["M12 17v5", "M9 3h6l-1 6 4 4H6l4-4z"],
    exp: ["M12 3v12", "M7 10l5 5 5-5", "M5 21h14"],
    edit: ["M12 20h9", "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"],
    trash: ["M3 6h18", "M8 6V4h8v2", "M6 6l1 14h10l1-14"],
    close: ["M18 6L6 18", "M6 6l12 12"],
    plus: ["M12 5v14", "M5 12h14"],
    copy: ["M9 9h11v11H9z", "M5 15H4V4h11v1"],
    file: ["M14 3H6v18h12V7z", "M14 3v4h4", "M9 13h6", "M9 17h4"],
    text: ["M4 6h16", "M4 10h16", "M4 14h10", "M4 18h7"],
    print: ["M6 9V3h12v6", "M6 18H4v-7h16v7h-2", "M6 14h12v7H6z"],
    lock: ["M5 11h14v10H5z", "M8 11V7a4 4 0 0 1 8 0v4"],
    spark: ["M12 3l2.2 5.3L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.7z"],
    search: ["M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z", "M20 20l-4-4"],
    info: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M12 16v-4", "M12 8h.01"],
    chev: ["M9 6l6 6-6 6"],
    type: ["M4 7V5h16v2", "M12 5v14", "M9 19h6"],
    link: ["M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1", "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"],
    imp: ["M12 15V3", "M7 8l5-5 5 5", "M5 21h14"],
    out: ["M14 4h6v6", "M20 4l-9 9", "M18 14v6H4V6h6"]
  };

  // ---------------------------------------------------------------- HTML -> Markdown (for chats read from the page)
  function toMd(root) {
    const out = [];
    const inline = (node) => {
      let s = "";
      for (const c of node.childNodes) {
        if (c.nodeType === 3) { s += c.nodeValue.replace(/\s+/g, " "); continue; }
        if (c.nodeType !== 1) continue;
        const t = c.tagName.toLowerCase();
        if (t === "br") s += "\n";
        else if (t === "code") s += "`" + c.textContent + "`";
        else if (t === "strong" || t === "b") s += "**" + inline(c).trim() + "**";
        else if (t === "em" || t === "i") s += "*" + inline(c).trim() + "*";
        else if (t === "del" || t === "s") s += "~~" + inline(c).trim() + "~~";
        else if (t === "a") { const h = c.getAttribute("href") || ""; const x = inline(c).trim(); s += h && !/^javascript:/i.test(h) ? "[" + x + "](" + c.href + ")" : x; }
        else if (t === "img") s += c.alt ? "[image: " + c.alt + "]" : "[image]";
        else if (/^(button|svg|style|script|textarea|input|select)$/.test(t)) continue;
        else s += inline(c);
      }
      return s;
    };
    const block = (node, depth) => {
      for (const c of node.childNodes) {
        if (c.nodeType === 3) { const t = squash(c.nodeValue); if (t) out.push(t, ""); continue; }
        if (c.nodeType !== 1) continue;
        const t = c.tagName.toLowerCase();
        if (/^(button|svg|style|script|textarea|input|select|nav)$/.test(t)) continue;
        if (/^h[1-6]$/.test(t)) out.push("#".repeat(Math.min(6, Number(t[1]) + 1)) + " " + squash(inline(c)), "");
        else if (t === "p") { const x = inline(c).trim(); if (x) out.push(x, ""); }
        else if (t === "pre") {
          const code = c.querySelector("code") || c;
          const lang = ((code.className || "").match(/language-([\w+#-]+)/) || [])[1] || "";
          out.push("```" + lang, code.textContent.replace(/\n+$/, ""), "```", "");
        }
        else if (t === "ul" || t === "ol") { list(c, depth || 0, t === "ol"); out.push(""); }
        else if (t === "blockquote") { const start = out.length; block(c, depth); for (let i = start; i < out.length; i++) out[i] = out[i] ? "> " + out[i] : ">"; out.push(""); }
        else if (t === "hr") out.push("---", "");
        else if (t === "table") table(c);
        else if (t === "br") continue;
        else if (hasBlockChild(c)) block(c, depth);
        else { const x = inline(c).trim(); if (x) out.push(x, ""); }
      }
    };
    const hasBlockChild = (n) => !!n.querySelector("p,pre,ul,ol,h1,h2,h3,h4,h5,h6,table,blockquote,div");
    const list = (node, depth, ordered) => {
      let i = Number(node.getAttribute("start")) || 1;
      for (const li of node.children) {
        if (li.tagName.toLowerCase() !== "li") continue;
        const head = el("div");
        const nested = [];
        for (const c of li.childNodes) {
          if (c.nodeType === 1 && /^(ul|ol)$/i.test(c.tagName)) nested.push(c);
          else head.appendChild(c.cloneNode(true));
        }
        out.push("  ".repeat(depth) + (ordered ? (i++) + ". " : "- ") + squash(inline(head)));
        for (const n of nested) list(n, depth + 1, n.tagName.toLowerCase() === "ol");
      }
    };
    const table = (node) => {
      const rows = [...node.querySelectorAll("tr")].map((tr) => [...tr.children].map((td) => squash(inline(td)).replace(/\|/g, "\\|")));
      if (!rows.length) return;
      out.push("| " + rows[0].join(" | ") + " |", "| " + rows[0].map(() => "---").join(" | ") + " |");
      for (const r of rows.slice(1)) out.push("| " + r.join(" | ") + " |");
      out.push("");
    };
    block(root, 0);
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  // ---------------------------------------------------------------- reading the open chat
  function domTurns(selector, roleOf, contentOf) {
    const turns = [];
    for (const node of document.querySelectorAll(selector)) {
      const role = roleOf(node);
      if (!role) continue;
      const content = contentOf ? contentOf(node) : node;
      const md = role === "user" ? squashLines(content.innerText || content.textContent) : toMd(content);
      if (md) turns.push({ role, md, node });
    }
    return turns;
  }
  const squashLines = (s) => String(s || "").replace(/ /g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

  async function claudeChat(id) {
    const orgs = [];
    const fromCookie = (document.cookie.match(/(?:^|;\s*)lastActiveOrg=([0-9a-f-]{36})/i) || [])[1];
    if (fromCookie) orgs.push(fromCookie);
    try {
      const r = await fetch("/api/organizations", { credentials: "include", headers: { accept: "application/json" } });
      if (r.ok) for (const o of await r.json()) if (o && o.uuid && !orgs.includes(o.uuid)) orgs.push(o.uuid);
    } catch (_) {}
    for (const org of orgs) {
      let data = null;
      try {
        const r = await fetch("/api/organizations/" + org + "/chat_conversations/" + id + "?tree=True&rendering_mode=messages&render_all_tools=false",
          { credentials: "include", headers: { accept: "application/json" } });
        if (!r.ok) continue;
        data = await r.json();
      } catch (_) { continue; }
      let msgs = Array.isArray(data.chat_messages) ? data.chat_messages : [];
      // keep only the branch that is on screen
      const byId = new Map(msgs.map((m) => [m.uuid, m]));
      if (data.current_leaf_message_uuid && byId.has(data.current_leaf_message_uuid)) {
        const line = [];
        let cur = byId.get(data.current_leaf_message_uuid), guard = 0;
        while (cur && guard++ < 5000) { line.unshift(cur); cur = byId.get(cur.parent_message_uuid); }
        if (line.length) msgs = line;
      }
      const messages = [];
      for (const m of msgs) {
        let text = typeof m.text === "string" ? m.text : "";
        if (!text && Array.isArray(m.content)) text = m.content.map((c) => (c && typeof c.text === "string" ? c.text : "")).filter(Boolean).join("\n\n");
        text = text.trim();
        if (text) messages.push({ role: m.sender === "human" ? "user" : "assistant", md: text });
      }
      if (messages.length) return { title: data.name || "", messages };
    }
    return null;
  }

  function pageTitle() {
    return squash(document.title.replace(/\s*[-|–]\s*(Claude|ChatGPT|Gemini|Google Gemini|Grok)\s*$/i, "")) || SITE.name + " chat";
  }

  // Returns { title, messages: [{role, md}], from: "api" | "page" } or null.
  async function readChat() {
    const id = SITE.chatId();
    if (id && SITE.api) {
      try {
        const viaApi = await SITE.api(id);
        if (viaApi && viaApi.messages.length) return { title: viaApi.title || pageTitle(), messages: viaApi.messages, from: "api" };
      } catch (_) {}
    }
    const turns = SITE.turns();
    if (!turns.length) return null;
    return { title: pageTitle(), messages: turns.map((t) => ({ role: t.role, md: t.md })), from: "page" };
  }

  function chatMarkdown(chat) {
    const when = new Date().toLocaleString();
    const lines = ["# " + chat.title, "", "_" + SITE.name + " chat exported with Claude Usage Meter on " + when + "_  ", "_" + location.href + "_", ""];
    for (const m of chat.messages) lines.push("## " + (m.role === "user" ? "You" : SITE.name), "", m.md, "");
    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }
  function chatText(chat) {
    const lines = [chat.title, "=".repeat(Math.min(60, chat.title.length || 4)), SITE.name + " chat · " + new Date().toLocaleString(), location.href, ""];
    for (const m of chat.messages) lines.push((m.role === "user" ? "YOU" : SITE.name.toUpperCase()) + ":", m.md, "");
    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }
  function fileName(title, ext) {
    const base = squash(title).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "chat";
    return base + "." + ext;
  }
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }));
    const a = el("a", { href: url, download: name });
    a.style.display = "none";
    document.documentElement.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
  }

  // ---------------------------------------------------------------- the chat box
  let lastEditable = null;
  document.addEventListener("focusin", (e) => {
    const t = e.target;
    if (t && t.nodeType === 1 && (t.isContentEditable || /^(textarea)$/i.test(t.tagName)) && !host.contains(t)) lastEditable = t;
  }, true);

  function composer() {
    for (const sel of SITE.composer) {
      const n = document.querySelector(sel);
      if (n && n.offsetParent !== null) return n;
    }
    return lastEditable && lastEditable.isConnected ? lastEditable : null;
  }
  function composerText() {
    const c = composer();
    if (!c) return "";
    return squashLines(/^textarea$/i.test(c.tagName) ? c.value : (c.innerText || c.textContent));
  }
  function insertIntoComposer(text) {
    const c = composer();
    if (!c) return false;
    c.focus();
    if (/^textarea$/i.test(c.tagName)) {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      const start = c.selectionStart == null ? c.value.length : c.selectionStart;
      setter.call(c, c.value.slice(0, start) + text + c.value.slice(c.selectionEnd == null ? start : c.selectionEnd));
      c.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    // caret to the end of what is already typed
    try { const sel = getSelection(); const r = document.createRange(); r.selectNodeContents(c); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); } catch (_) {}
    // Rich editors (ProseMirror, Quill) handle a paste themselves, keeping line breaks.
    let handled = false;
    try {
      const dt = new DataTransfer();
      dt.setData("text/plain", text);
      const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
      handled = !c.dispatchEvent(ev);
    } catch (_) {}
    if (!handled) {
      try { handled = document.execCommand("insertText", false, text); } catch (_) {}
    }
    if (!handled) { c.textContent = (c.textContent || "") + text; c.dispatchEvent(new InputEvent("input", { bubbles: true, data: text, inputType: "insertText" })); }
    return true;
  }

  // ---------------------------------------------------------------- selection (for pins)
  let lastSelection = { text: "", at: 0 };
  function noteSelection() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed) return;
    const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    if (!node || host.contains(node)) return;
    if (node.closest && node.closest('[contenteditable="true"], textarea, input')) return;   // typing, not reading
    const text = squashLines(sel.toString());
    if (text.length >= 3) lastSelection = { text, at: Date.now() };
  }
  document.addEventListener("mouseup", () => setTimeout(noteSelection, 0), true);
  document.addEventListener("keyup", (e) => { if (e.shiftKey || e.key === "Shift") noteSelection(); }, true);
  const freshSelection = () => (Date.now() - lastSelection.at < 120000 ? lastSelection.text : "");

  // Finds the pinned text on the page, scrolls to it and selects it.
  function findOnPage(text) {
    const lines = String(text).split("\n").map((l) => squash(l.replace(/^[#>\-*\d.\s`]+/, "").replace(/[*_`]/g, ""))).filter((l) => l.length >= 8);
    const needles = [squash(text).slice(0, 80)].concat(lines.slice(0, 3).map((l) => l.slice(0, 80)), lines.slice(0, 1).map((l) => l.slice(0, 30)));
    try { getSelection().removeAllRanges(); } catch (_) {}
    for (const needle of needles) {
      if (!needle) continue;
      let ok = false;
      try { ok = window.find(needle, false, false, true, false, false, false); } catch (_) {}
      if (!ok) continue;
      const sel = getSelection();
      const node = sel && sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
      if (node && !host.contains(node)) { try { node.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (_) {} return true; }
    }
    return false;
  }

  // ---------------------------------------------------------------- UI
  const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.wrap{--bg:#fff;--bg2:#f4f4f6;--line:#e6e6ea;--ink:#18181b;--sub:#6b6b76;--acc:#d97757;--accsoft:rgba(217,119,87,.16);--tint:rgba(217,119,87,.12);--tinthi:rgba(217,119,87,.2);--tintline:rgba(217,119,87,.38);--tintink:#9c4a2f;--chipbg:rgba(217,119,87,.12);--chipline:rgba(217,119,87,.28);--chipink:#9c4a2f;--btnbg:var(--bg);--btnhi:var(--bg2);--btnline:var(--line);
  --danger:#c0362c;--errbg:#fdecea;--ok:#1d6b3a;--okbg:#e8f5ec;
  font:13px/1.45 ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased}
.wrap.dark{--bg:#1c1c1f;--bg2:#27272b;--line:#34343a;--ink:#f4f4f5;--sub:#a1a1aa;--acc:#e08a6d;--accsoft:rgba(224,138,109,.2);--tint:rgba(224,138,109,.14);--tinthi:rgba(224,138,109,.22);--tintline:rgba(224,138,109,.4);--tintink:#f2b09a;--chipbg:rgba(224,138,109,.14);--chipline:rgba(224,138,109,.3);--chipink:#f2b09a;--btnbg:var(--bg);--btnhi:var(--bg2);--btnline:var(--line);
  --danger:#ff8a7a;--errbg:rgba(255,99,82,.12);--ok:#7bd88f;--okbg:rgba(123,216,143,.12)}
button{font:inherit;color:inherit;cursor:pointer}
.launch{position:fixed;right:10px;width:38px;height:38px;padding:0;border-radius:50%;border:1px solid #dfe2ea;background:#fff;color:#16181d;
  display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,.18);z-index:2147483000;touch-action:none}
.launch .logo{width:26px;height:26px;display:block;margin:-1px 0 0 1px;pointer-events:none}
.launch:hover,.launch:focus-visible{border-color:rgba(217,119,87,.5);box-shadow:0 0 0 3px rgba(217,119,87,.2),0 4px 14px rgba(0,0,0,.18);outline:none}
.launch.open{border-color:rgba(217,119,87,.6);box-shadow:0 0 0 3px rgba(217,119,87,.32),0 4px 14px rgba(0,0,0,.18)}
.tip{position:absolute;right:calc(100% + 10px);top:50%;transform:translate(4px,-50%);width:248px;padding:9px 11px;border-radius:10px;
  background:var(--bg);color:var(--ink);border:1px solid var(--line);box-shadow:0 8px 24px rgba(0,0,0,.22);text-align:left;font-size:12px;line-height:1.4;
  opacity:0;visibility:hidden;pointer-events:none;transition:opacity .12s ease,transform .12s ease,visibility 0s linear .12s}
.tip b{display:block;font-size:13px;margin-bottom:2px}
.tip .k{display:block;margin-top:5px;color:var(--sub);font-size:11px}
.tip kbd{font:inherit;font-weight:600;padding:0 4px;border:1px solid var(--line);border-radius:4px;background:var(--bg2)}
.launch:hover .tip,.launch:focus-visible .tip{opacity:1;visibility:visible;transform:translate(0,-50%);transition-delay:0s,0s,0s}
.launch.open .tip,.launch.dragging .tip{display:none}
.panel{position:fixed;right:58px;width:344px;max-width:calc(100vw - 72px);max-height:min(540px,calc(100vh - 24px));display:flex;flex-direction:column;
  background:var(--bg);border:1px solid var(--line);border-radius:16px;z-index:2147483000;overflow:hidden;
  box-shadow:0 1px 2px rgba(0,0,0,.06),0 12px 32px -8px rgba(0,0,0,.22);animation:pop .14s ease-out}
@keyframes pop{from{opacity:0;transform:translateY(6px) scale(.98)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.panel{animation:none}}
.head{display:flex;align-items:center;gap:9px;padding:12px 10px 10px 14px}
.head .logo{width:20px;height:20px;display:block;flex:none}
.head .ttl{flex:1;min-width:0;display:flex;align-items:baseline;gap:6px}
.head b{font-size:13.5px;font-weight:600;letter-spacing:-.01em}
.head .ttl span{font-size:12px;color:var(--sub)}
.x{border:0;background:transparent;width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--sub)}
.x:hover{background:var(--bg2);color:var(--ink)}
.tabs{display:flex;gap:2px;margin:0 12px 4px;padding:3px;background:var(--bg2);border-radius:10px}
.tab{flex:1 1 auto;min-width:0;border:0;background:transparent;min-height:40px;padding:4px 6px;border-radius:7px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;white-space:nowrap;font-size:11.5px!important;line-height:1.15;color:var(--sub);font-weight:500;font-size:12.5px}
.tab:hover{color:var(--ink)}
.tab[aria-selected="true"]{background:var(--bg);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08),0 0 0 1px var(--line)}
.tab[aria-selected="true"] svg{color:var(--acc)}
.body{padding:10px 12px 12px;overflow:auto;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}
.row{display:flex;gap:8px;align-items:center}
.row.end{justify-content:flex-end}
.btn{border:1px solid var(--btnline);background:var(--btnbg);border-radius:8px;padding:0 11px;height:32px;display:inline-flex;align-items:center;justify-content:center;gap:6px;font-weight:500;font-size:12.5px;white-space:nowrap;transition:background .12s,border-color .12s}
.btn:hover{background:var(--btnhi)}
.btn:active{transform:translateY(.5px)}
.btn.primary{background:var(--tint);border-color:var(--tintline);color:var(--tintink);font-weight:600}
.btn.primary:hover{background:var(--tinthi)}
.btn.grow{flex:1}
.btn[disabled]{opacity:.45;cursor:default;transform:none}
.btn.primary[disabled]{background:var(--tint)}
input,textarea{font:inherit;font-size:13px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:7px 10px;width:100%;transition:border-color .12s,box-shadow .12s}
input::placeholder,textarea::placeholder{color:var(--sub);opacity:.8}
textarea{min-height:110px;resize:vertical;line-height:1.5}
input:focus,textarea:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px var(--accsoft)}
button:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
.search{position:relative}
.search svg{position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--sub);pointer-events:none}
.search input{padding-left:30px;height:32px}
.list{display:flex;flex-direction:column;gap:2px;margin:0 -6px}
.item{border-radius:10px;display:flex;align-items:center;position:relative}
.item:hover,.item:focus-within{background:var(--bg2)}
.item .main{flex:1;min-width:0;border:0;background:transparent;text-align:left;padding:8px 6px 8px 8px;border-radius:10px}
a.main{display:block;color:inherit;text-decoration:none;cursor:pointer}
.item .ren{flex:1;margin:4px 0 4px 6px;height:32px}
.item .t{font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:6px}
.item .t span{overflow:hidden;text-overflow:ellipsis}
.item .s{color:var(--sub);font-size:12px;margin-top:1px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap;word-break:break-word}
.chip{flex:none;font-size:10.5px;font-weight:600;padding:1px 6px;border-radius:999px;background:var(--chipbg);border:1px solid var(--chipline);color:var(--chipink)}
.item .acts{display:flex;gap:1px;padding-right:4px;opacity:0;transition:opacity .12s}
.item:hover .acts,.item:focus-within .acts{opacity:1}
@media (hover:none){.item .acts{opacity:1}}
.ib{border:0;background:transparent;width:28px;height:28px;border-radius:7px;display:flex;align-items:center;justify-content:center;color:var(--sub)}
.ib:hover{background:var(--bg);color:var(--ink)}
.ib.del:hover{color:var(--danger)}
.empty{display:flex;flex-direction:column;align-items:center;text-align:center;padding:18px 10px 10px;gap:4px}
.empty .ic{width:40px;height:40px;border-radius:12px;background:var(--chipbg);border:1px solid var(--chipline);color:var(--chipink);display:flex;align-items:center;justify-content:center;margin-bottom:6px}
.empty b{font-size:13px;font-weight:600}
.empty p{margin:0;color:var(--sub);font-size:12px;max-width:240px}
.hint{color:var(--sub);font-size:12px;display:flex;gap:6px;align-items:flex-start}
.hint svg{flex:none;margin-top:2px}
.tab svg{flex:none}
.item .s.url{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.io{display:flex;gap:6px;justify-content:flex-end;align-items:center;margin-top:-2px}
.io .lab{flex:1;color:var(--sub);font-size:11.5px}
.io button{border:1px solid var(--btnline);background:var(--btnbg);border-radius:7px;height:26px;padding:0 9px;display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:500;color:var(--ink)}
.io button:hover{background:var(--btnhi)}
.foot{display:flex;align-items:center;gap:6px;padding:9px 14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-top:1px solid var(--line);color:var(--sub);font-size:11.5px}
.foot svg{flex:none}
.msg{font-size:12px;padding:7px 10px;border-radius:8px;background:var(--okbg);color:var(--ok);font-weight:500}
.msg.err{background:var(--errbg);color:var(--danger)}
.opts{display:flex;flex-direction:column;gap:2px;margin:0 -6px}
.opt{border:0;background:transparent;display:flex;align-items:center;gap:10px;padding:8px;border-radius:10px;text-align:left;width:100%}
.opt:hover{background:var(--bg2)}
.opt .ic{width:32px;height:32px;border-radius:9px;flex:none;display:flex;align-items:center;justify-content:center;background:var(--bg2);color:var(--ink);border:1px solid var(--line)}
.opt:hover .ic{background:var(--tint);color:var(--tintink);border-color:var(--tintline)}
.opt .tx{flex:1;min-width:0}
.opt b{display:block;font-size:13px;font-weight:600}
.opt span{display:block;color:var(--sub);font-size:12px}
.opt .go{color:var(--sub);opacity:.6}
.field{display:flex;flex-direction:column;gap:5px}
label{font-size:12px;font-weight:500;color:var(--sub);display:block}
.qb{position:fixed;width:28px;height:28px;padding:0;border-radius:9px;border:1px solid var(--tintline);background:var(--bg);color:var(--tintink);
  align-items:center;justify-content:center;z-index:2147482990;box-shadow:0 2px 8px rgba(0,0,0,.12);transition:background .12s}
.qb:hover,.qb:focus-visible{background:var(--tint);outline:none}
.qtip{position:absolute;bottom:calc(100% + 6px + var(--lift,0px));right:0;white-space:nowrap;padding:5px 8px;border-radius:7px;font-size:11.5px;font-weight:500;
  background:var(--bg);color:var(--ink);border:1px solid var(--line);box-shadow:0 4px 14px rgba(0,0,0,.18);opacity:0;visibility:hidden;pointer-events:none;transition:opacity .1s}
.qb:hover .qtip,.qb:focus-visible .qtip{opacity:1;visibility:visible}
.qb.toasting .qtip{display:none}
.qb.chat-save{width:30px;height:30px;border-radius:50%}
.qb.chat-save.saved{background:var(--tint)}
.qtoast{position:fixed;z-index:2147483001;padding:6px 10px;border-radius:8px;font-size:12px;font-weight:500;white-space:nowrap;
  background:linear-gradient(var(--okbg),var(--okbg)),var(--bg);color:var(--ok);border:1px solid var(--line);box-shadow:0 4px 14px rgba(0,0,0,.15)}
.qtoast.err{background:linear-gradient(var(--errbg),var(--errbg)),var(--bg);color:var(--danger)}
`;

  // A copy of this script left behind by an earlier install or an extension
  // reload ("orphaned": it can no longer read storage, so it misses the on/off
  // switch) may still have its button on the page. This copy tags its own
  // host and hides every other one with a page style, and removes them.
  const GEN = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const host = el("div", { id: "cum-chat-tools-host", "data-cum-gen": GEN });
  const guard = el("style", { "data-cum-guard": GEN, text: '#cum-chat-tools-host:not([data-cum-gen="' + GEN + '"]){display:none!important}' });
  const dropOld = () => { for (const h of document.querySelectorAll("#cum-chat-tools-host")) if (h !== host) h.remove(); };
  const shadow = host.attachShadow({ mode: "open" });
  try { const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); shadow.adoptedStyleSheets = [sheet]; }
  catch (_) { shadow.appendChild(el("style", { text: CSS })); }
  const wrap = el("div", { class: "wrap" });
  shadow.appendChild(wrap);

  const isDark = () => {
    const h = document.documentElement, b = document.body;
    if (h.classList.contains("dark") || h.getAttribute("data-mode") === "dark" || h.getAttribute("data-theme") === "dark" || (b && b.classList.contains("dark-theme"))) return true;
    if (h.classList.contains("light") || h.getAttribute("data-mode") === "light" || (b && b.classList.contains("light-theme"))) return false;
    return matchMedia("(prefers-color-scheme: dark)").matches;
  };

  let ui = { tab: "prompts", bottom: 120 };
  let open = false, flash = null, editing = null, query = "";
  let prompts = [], pins = [], chats = [];

  // The launcher shows the Claude Usage Meter logo (same art as icons/usage-meter-logo.svg) so
  // people can tell which extension added it, and a hover/focus tooltip that says what it does.
  // Each copy of the logo needs its own gradient ids: the launcher and the panel header both
  // draw it, and url(#id) resolves to the first match in the shadow root.
  let logoN = 0;
  function brandLogo() {
    const n = ++logoN, gid = (k) => "cumt-" + k + n;
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, kids) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); for (const c of kids || []) n.appendChild(c); return n; };
    const grad = (id, y2, stops) => mk("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: 0, y1: 20, x2: 0, y2 },
      stops.map(([o, c]) => mk("stop", { offset: o, "stop-color": c })));
    const coral = "url(#" + gid("c") + ")";
    return mk("svg", { class: "logo", viewBox: "20 10 236 236", "aria-hidden": "true", focusable: "false" }, [
      mk("defs", {}, [
        grad(gid("c"), 240, [["0", "#E3876A"], ["1", "#CF6A4A"]]),
        grad(gid("g"), 100, [["0", "#B9B6AE"], ["1", "#A4A199"]])]),
      mk("path", { d: "M 46.325,236.800 A 168.960,168.960 0 0 1 209.920,25.600", stroke: "url(#" + gid("g") + ")", "stroke-width": "40.96", fill: "none" }),
      mk("path", { d: "M 46.325,236.800 A 168.960,168.960 0 0 1 76.345,91.094", stroke: coral, "stroke-width": "40.96", fill: "none" }),
      mk("polygon", { points: "201.871,163.230 93.548,104.419 177.572,194.600", fill: coral, stroke: coral, "stroke-width": "3", "stroke-linejoin": "round" }),
      mk("circle", { cx: "209.920", cy: "194.560", r: "42.240", fill: coral }),
      mk("g", { transform: "translate(171.933,156.544) scale(1.9234)" }, [mk("path", { fill: "#FFFFFF", d: "m7.75 26.27 7.77-4.36.13-.38-.13-.21h-.38l-1.3-.08-4.44-.12-3.850-.16-3.73-.2-.94-.2-.88-1.16.09-.58.79-.53 1.13.1 2.5.17 3.75.26 2.72.16 4.03.42h.64l.09-.26-.22-.16-.17-.16-3.88-2.63-4.2-2.78-2.2-1.6-1.19-.81-.6-.76-.26-1.66 1.08-1.19 1.45.1.37.1 1.47 1.13 3.14 2.43 4.1 3.02.6.5.24-.17.03-.12-.27-.45-2.23-4.03-2.38-4.1-1.06-1.7-.28-1.020c-.1-.42-.17-.77-.17-1.2l1.23-1.67.68-.22 1.64.22.69.6 1.02 2.33 1.65 3.67 2.56 4.99.75 1.48.4 1.37.15.42h.26v-.24l.21-2.81.39-3.45.38-4.44.13-1.25.62-1.5 1.23-.81.96.46.79 1.13-.11.73-.47 3.05-.92 4.78-.6 3.2h.35l.4-.4 1.62-2.15 2.72-3.4 1.2-1.35 1.4-1.49.9-.71h1.7l1.25 1.86-.56 1.92-1.75 2.220-1.45 1.88-2.08 2.8-1.3 2.24.12.18.31-.03 4.7-1 2.54-.46 3.03-.52 1.37.64.15.65-.54 1.33-3.24.8-3.8.76-5.66 1.34-.07.05.08.1 2.55.24 1.09.06h2.67l4.97.37 1.3.86.78 1.05-.13.8-2 1.02-2.7-.64-6.3-1.5-2.16-.54h-.3v.18l1.8 1.76 3.3 2.98 4.13 3.84.21.95-.53.75-.56-.08-3.630-2.73-1.4-1.23-3.17-2.67h-.21v.28l.73 1.07 3.86 5.8.2 1.78-.28.58-1 .35-1.1-.2-2.26-3.17-2.33-3.57-1.88-3.2-.23.13-1.11 11.95-.52.61-1.2.46-1-.76-.53-1.23.53-2.43.64-3.17.52-2.52.47-3.13.28-1.04-.02-.07-.23.03-2.36 3.24-3.59 4.85-2.84 3.04-.68.27-1.18-.61.11-1.09.66-.97 3.93-5 2.37-3.1 1.53-1.79-.01-.26h-.09l-10.44 6.78-1.86.24-.8-.75.1-1.23.38-.4 3.14-2.16z" })])]);
  }
  const tip = el("span", { class: "tip", role: "tooltip", id: "cumt-tip" }, [
    el("b", { text: "Claude Usage Meter tools" }),
    "Save and reuse prompts, pin replies, save chat links, and export this chat.",
    el("span", { class: "k" }, ["Click to open · drag to move · ", el("kbd", { text: "Alt+Shift+A" })])]);
  const launch = el("button", { class: "launch", type: "button", "aria-label": "Claude Usage Meter tools: saved prompts, pinned replies, saved chats link and chat export", "aria-describedby": "cumt-tip" }, [brandLogo(), tip]);
  // match the tooltip to the page theme before it shows
  launch.addEventListener("pointerenter", () => { if (!open) wrap.classList.toggle("dark", isDark()); });
  launch.addEventListener("focus", () => { if (!open) wrap.classList.toggle("dark", isDark()); });
  const panel = el("div", { class: "panel", role: "dialog", "aria-label": "Claude Usage Meter tools" });
  panel.style.display = "none";
  wrap.appendChild(panel);
  wrap.appendChild(launch);

  function place() {
    const b = Math.max(12, Math.min(innerHeight - 50, ui.bottom));
    launch.style.bottom = b + "px";
    panel.style.bottom = Math.max(12, Math.min(b, innerHeight - 200)) + "px";
  }

  // drag the launcher up and down; a plain click opens the panel
  let drag = null;
  launch.addEventListener("pointerdown", (e) => { drag = { y: e.clientY, bottom: ui.bottom, moved: false }; launch.setPointerCapture(e.pointerId); });
  launch.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dy = drag.y - e.clientY;
    if (Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) { launch.classList.add("dragging"); ui.bottom = drag.bottom + dy; place(); try { queuePlace(); } catch (_) {} }
  });
  launch.addEventListener("pointerup", () => {
    const moved = drag && drag.moved;
    drag = null;
    launch.classList.remove("dragging");
    if (moved) store.set(K_UI, ui); else toggle();
  });

  function toggle(to) {
    open = to == null ? !open : to;
    panel.style.display = open ? "flex" : "none";
    launch.classList.toggle("open", open);
    if (open) { wrap.classList.toggle("dark", isDark()); render(); }
    try { queuePlace(); } catch (_) {}   // the "Save this chat" button hides while the panel is open
  }
  function say(text, isError) { flash = { text, err: !!isError }; render(); setTimeout(() => { if (flash && flash.text === text) { flash = null; render(); } }, 3500); }

  const FOOT = {
    prompts: "Click a prompt to insert it. Kept in this browser only.",
    pins: "Pinned replies are kept in this browser only.",
    chats: "Saved chat links are kept in this browser only.",
    export: "Made in your browser. Nothing is uploaded."
  };
  function render() {
    if (!open) return;
    panel.textContent = "";
    panel.appendChild(el("div", { class: "head" }, [brandLogo(),
      el("div", { class: "ttl" }, [el("b", { text: "Claude Usage Meter" }), el("span", { text: "Tools" })]),
      el("button", { class: "x", type: "button", title: "Close (Esc)", "aria-label": "Close", onclick: () => toggle(false) }, icon(I.close, 16))]));
    const tab = (id, label, ic) => el("button", { class: "tab", type: "button", role: "tab", "aria-selected": String(ui.tab === id),
      onclick: () => { ui.tab = id; editing = null; query = ""; store.set(K_UI, ui); render(); } }, [icon(ic, 14), label]);
    panel.appendChild(el("div", { class: "tabs", role: "tablist" }, [tab("prompts", "Prompts", I.prompt), tab("pins", "Pinned replies", I.pin), tab("chats", "Saved chats link", I.link), tab("export", "Export", I.exp)]));
    const body = el("div", { class: "body" });
    if (flash) body.appendChild(el("div", { class: "msg" + (flash.err ? " err" : ""), role: "status", text: flash.text }));
    if (ui.tab === "prompts") renderPrompts(body);
    else if (ui.tab === "pins") renderPins(body);
    else if (ui.tab === "chats") renderChats(body);
    else renderExport(body);
    panel.appendChild(body);
    if (!(ui.tab === "prompts" && editing)) panel.appendChild(el("div", { class: "foot" }, [icon(I.lock, 12), FOOT[ui.tab]]));
  }

  const emptyState = (ic, title, text) => el("div", { class: "empty" }, [el("div", { class: "ic" }, icon(ic, 18)), el("b", { text: title }), el("p", { text: text })]);

  // ---- Prompts
  function renderPrompts(body) {
    if (editing) {
      const title = el("input", { type: "text", placeholder: "e.g. Summarize as bullet points", maxlength: "80" });
      const text = el("textarea", { placeholder: "Write the prompt you want to reuse" });
      title.value = editing.title || ""; text.value = editing.text || "";
      body.appendChild(el("div", { class: "field" }, [el("label", { text: editing.id ? "Name" : "Name (optional)" }), title]));
      body.appendChild(el("div", { class: "field" }, [el("label", { text: "Prompt" }), text]));
      body.appendChild(el("div", { class: "row end" }, [
        el("button", { class: "btn", type: "button", text: "Cancel", onclick: () => { editing = null; render(); } }),
        el("button", { class: "btn primary", type: "button", text: editing.id ? "Save changes" : "Save prompt", onclick: async () => {
          const t = text.value.trim();
          if (!t) { say("Write the prompt text first.", true); return; }
          const name = title.value.trim() || squash(t).slice(0, 48);
          if (editing.id) { const p = prompts.find((x) => x.id === editing.id); if (p) { p.title = name; p.text = t; } }
          else {
            prompts.unshift({ id: uid(), title: name, text: t, at: Date.now() });
          }
          await store.set(K_PROMPTS, prompts); editing = null; say("Prompt saved.");
        } })
      ]));
      setTimeout(() => (editing && editing.text ? title : text).focus(), 0);
      return;
    }
    body.appendChild(el("div", { class: "row" }, [
      el("button", { class: "btn primary grow", type: "button", onclick: () => { editing = { title: "", text: "" }; render(); } }, [icon(I.plus, 14), "New prompt"]),
      el("button", { class: "btn grow", type: "button", title: "Save the text currently in the chat box as a prompt", onclick: () => {
        const t = composerText();
        if (!t) { say("The chat box is empty. Type a prompt there first.", true); return; }
        editing = { title: "", text: t }; render();
      } }, [icon(I.type, 14), "Save typed text"])
    ]));
    if (prompts.length > 4) {
      const search = el("input", { type: "search", placeholder: "Search prompts", "aria-label": "Search prompts" });
      search.value = query;
      search.addEventListener("input", () => { query = search.value; drawList(); });
      body.appendChild(el("div", { class: "search" }, [icon(I.search, 14), search]));
    }
    const listBox = el("div", { class: "list" });
    body.appendChild(listBox);
    const drawList = () => {
      listBox.textContent = "";
      const q = query.trim().toLowerCase();
      const shown = prompts.filter((p) => !q || (p.title + " " + p.text).toLowerCase().includes(q));
      if (!shown.length) {
        listBox.appendChild(prompts.length ? el("div", { class: "hint", text: "No prompt matches." })
          : emptyState(I.prompt, "No saved prompts yet", "Save a prompt once and reuse it in any Claude chat."));
        return;
      }
      for (const p of shown) {
        listBox.appendChild(el("div", { class: "item" }, [
          el("button", { class: "main", type: "button", title: "Insert into the chat box", onclick: () => {
            if (insertIntoComposer(p.text)) { toggle(false); } else say("Could not find the chat box on this page.", true);
          } }, [el("div", { class: "t" }, el("span", { text: p.title })), el("div", { class: "s", text: p.text })]),
          el("div", { class: "acts" }, [
            el("button", { class: "ib", type: "button", title: "Edit", "aria-label": "Edit prompt", onclick: () => { editing = { id: p.id, title: p.title, text: p.text }; render(); } }, icon(I.edit, 14)),
            el("button", { class: "ib del", type: "button", title: "Delete", "aria-label": "Delete prompt", onclick: async () => { prompts = prompts.filter((x) => x.id !== p.id); await store.set(K_PROMPTS, prompts); render(); } }, icon(I.trash, 14))
          ])
        ]));
      }
    };
    drawList();
    body.appendChild(ioRow("prompts"));
  }

  // ---- Pins
  async function addPin(text, how) {
    text = squashLines(text);
    if (!text) return;
    pins.unshift({ id: uid(), site: SITE.id, url: location.origin + location.pathname, title: pageTitle(), text: text.slice(0, 20000), at: Date.now() });
    await store.set(K_PINS, pins);
    lastSelection = { text: "", at: 0 };
    say(how === "reply" ? "Last reply pinned." : "Selection pinned.");
  }
  function renderPins(body) {
    const sel = freshSelection();
    body.appendChild(el("div", { class: "row" }, [
      el("button", { class: "btn primary grow", type: "button", disabled: !sel, title: sel ? "Pin the text you selected" : "Select some text in the chat first", onclick: () => addPin(sel, "sel") }, [icon(I.pin, 14), "Pin selection"]),
      el("button", { class: "btn grow", type: "button", title: "Pin the most recent reply in this chat", onclick: () => {
        const turns = SITE.turns().filter((t) => t.role === "assistant");
        if (!turns.length) { say("No reply found on this page. Select the text and use Pin selection.", true); return; }
        addPin(turns[turns.length - 1].md, "reply");
      } }, "Pin last reply")
    ]));
    if (!sel) body.appendChild(el("div", { class: "hint" }, [icon(I.info, 13), "To pin part of a reply, select it in the chat, then open this tab."]));
    const here = location.origin + location.pathname;
    const listBox = el("div", { class: "list" });
    if (!pins.length) listBox.appendChild(emptyState(I.pin, "No pinned replies yet", "Pin the answers you want to find again, even in other chats."));
    const order = pins.slice().sort((a, b) => (a.url === here ? 0 : 1) - (b.url === here ? 0 : 1) || b.at - a.at);
    for (const p of order) {
      const same = p.url === here;
      const siteName = { claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini", grok: "Grok" }[p.site] || "";
      listBox.appendChild(el("div", { class: "item" }, [
        el("button", { class: "main", type: "button", title: same ? "Jump to this text" : "Open the chat this was pinned in", onclick: async () => {
          if (same) { toggle(false); if (!findOnPage(p.text)) { toggle(true); say("Could not find that text on the page. It may be further up in the chat: scroll up and try again.", true); } }
          else { await store.set(K_JUMP, { id: p.id, at: Date.now() }); location.href = p.url; }
        } }, [el("div", { class: "t" }, [same ? el("span", { class: "chip", text: "This chat" }) : siteName ? el("span", { class: "chip", text: siteName }) : null, el("span", { text: p.title })]),
          el("div", { class: "s", text: p.text })]),
        el("div", { class: "acts" }, [
          el("button", { class: "ib", type: "button", title: "Copy text", "aria-label": "Copy pinned text", onclick: () => navigator.clipboard.writeText(p.text).then(() => say("Copied."), () => say("Copy was blocked by the browser.", true)) }, icon(I.copy, 14)),
          el("button", { class: "ib del", type: "button", title: "Remove pinned reply", "aria-label": "Remove pinned reply", onclick: async () => { pins = pins.filter((x) => x.id !== p.id); await store.set(K_PINS, pins); render(); } }, icon(I.trash, 14))
        ])
      ]));
    }
    body.appendChild(listBox);
  }

  // ---- Saved chats (links to whole conversations, any of the four sites)
  const SITE_NAMES = { claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini", grok: "Grok" };
  const hereUrl = () => location.origin + location.pathname;
  async function saveThisChat() {
    if (!SITE.chatId()) { say("Open a conversation first, then save its link.", true); return; }
    const url = hereUrl();
    const old = chats.find((c) => c.url === url);
    if (old) { old.title = pageTitle(); await store.set(K_CHATS, chats); say("This chat link is already saved."); return; }
    chats.unshift({ id: uid(), site: SITE.id, url, title: pageTitle(), at: Date.now() });
    await store.set(K_CHATS, chats);
    say("Chat link saved.");
  }
  function renameRow(row, c) {
    const box = el("input", { type: "text", class: "ren", maxlength: "120", "aria-label": "Name for this saved chat link" });
    box.value = c.title;
    let done = false;
    const finish = async (keep) => {
      if (done) return; done = true;
      const name = squash(box.value);
      if (keep && name && name !== c.title) { c.title = name.slice(0, 120); await store.set(K_CHATS, chats); }
      render();
    };
    box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") finish(true); else if (e.key === "Escape") finish(false); });
    box.addEventListener("blur", () => finish(true));
    row.textContent = "";
    row.appendChild(box);
    box.focus(); box.select();
  }
  function renderChats(body) {
    const url = hereUrl();
    const onChat = !!SITE.chatId();
    const saved = chats.some((c) => c.url === url);
    body.appendChild(el("div", { class: "row" }, [
      el("button", { class: "btn primary grow", type: "button", disabled: !onChat || saved,
        title: !onChat ? "Open a conversation first" : saved ? "This chat link is already saved" : "Save a link to this chat",
        onclick: saveThisChat }, [icon(saved ? I.pin : I.plus, 14), saved ? "Chat link saved" : "Save this chat link"])
    ]));
    if (chats.length > 4) {
      const search = el("input", { type: "search", placeholder: "Search saved chat links", "aria-label": "Search saved chat links" });
      search.value = query;
      search.addEventListener("input", () => { query = search.value; drawList(); });
      body.appendChild(el("div", { class: "search" }, [icon(I.search, 14), search]));
    }
    const listBox = el("div", { class: "list" });
    body.appendChild(listBox);
    const drawList = () => {
      listBox.textContent = "";
      const q = query.trim().toLowerCase();
      const shown = chats.filter((c) => !q || (c.title + " " + c.url).toLowerCase().includes(q));
      if (!shown.length) {
        listBox.appendChild(chats.length ? el("div", { class: "hint", text: "No saved chat link matches." })
          : emptyState(I.link, "No saved chat links yet", "Save links to the chats you come back to and open them in one click."));
        return;
      }
      for (const c of shown) {
        const same = c.url === url;
        listBox.appendChild(el("div", { class: "item" }, [
          el("a", { class: "main", href: c.url, title: same ? "You are in this chat" : "Open this chat (Ctrl/Cmd-click for a new tab)", onclick: (e) => { if (same) { e.preventDefault(); toggle(false); } } },
            [el("div", { class: "t" }, [same ? el("span", { class: "chip", text: "This chat" }) : el("span", { class: "chip", text: SITE_NAMES[c.site] || "Link" }), el("span", { text: c.title })]),
              el("div", { class: "s url", text: c.url.replace(/^https?:\/\//, "") })]),
          el("div", { class: "acts" }, [
            el("button", { class: "ib", type: "button", title: "Rename", "aria-label": "Rename saved chat link", onclick: (e) => renameRow(e.currentTarget.closest(".item"), c) }, icon(I.edit, 14)),
            el("button", { class: "ib del", type: "button", title: "Remove", "aria-label": "Remove saved chat link", onclick: async () => { chats = chats.filter((x) => x.id !== c.id); await store.set(K_CHATS, chats); render(); } }, icon(I.trash, 14))
          ])
        ]));
      }
    };
    drawList();
    body.appendChild(ioRow("chats"));
  }

  // ---- Import / export (saved prompts and saved chats), as a JSON file
  // File: { app: "Claude Usage Meter", kind: "prompts" | "chats", version: 1, exported, items: [...] }
  // Import also takes a plain array of items, and for prompts a .txt file
  // (prompts separated by a line with only ---) or plain strings.
  const IO = {
    prompts: {
      noun: "prompts", key: K_PROMPTS, get: () => prompts, set: (v) => { prompts = v; },
      clean: (x) => {
        if (typeof x === "string") x = { text: x };
        const text = x && typeof x.text === "string" ? squashLines(x.text).slice(0, 20000) : "";
        if (!text) return null;
        const title = squash(typeof x.title === "string" && x.title.trim() ? x.title : text).slice(0, 80);
        return { id: uid(), title, text, at: Number(x.at) || Date.now() };
      },
      same: (a, b) => a.text === b.text
    },
    chats: {
      noun: "saved chat links", key: K_CHATS, get: () => chats, set: (v) => { chats = v; },
      clean: (x) => {
        if (typeof x === "string") x = { url: x };
        let u;
        try { u = new URL(x && x.url); } catch (_) { return null; }
        if (u.protocol !== "https:") return null;
        const site = { "claude.ai": "claude", "chatgpt.com": "chatgpt", "chat.openai.com": "chatgpt", "gemini.google.com": "gemini", "grok.com": "grok" }[u.hostname] || "";
        const url = u.origin + u.pathname;
        return { id: uid(), site, url, title: squash(typeof x.title === "string" && x.title.trim() ? x.title : url).slice(0, 120), at: Number(x.at) || Date.now() };
      },
      same: (a, b) => a.url === b.url
    }
  };
  function exportList(kind) {
    const k = IO[kind], items = k.get();
    if (!items.length) { say("Nothing to export yet.", true); return; }
    const doc = { app: "Claude Usage Meter", kind, version: 1, exported: new Date().toISOString(),
      items: items.map((x) => (kind === "prompts" ? { title: x.title, text: x.text, at: x.at } : { title: x.title, url: x.url, site: x.site, at: x.at })) };
    download("claude-usage-meter-" + kind + "-" + new Date().toISOString().slice(0, 10) + ".json", JSON.stringify(doc, null, 2), "application/json");
    say("Exported " + items.length + " " + k.noun + ".");
  }
  function parseImport(kind, name, text) {
    text = text.replace(/^\uFEFF/, "");
    if (/\.json$/i.test(name) || /^\s*[[{]/.test(text)) {
      const data = JSON.parse(text);
      if (Array.isArray(data)) return data;
      if (data && Array.isArray(data.items)) {
        if (data.kind && data.kind !== kind) throw new Error("this file holds " + (data.kind === "chats" ? "saved chat links" : data.kind) + ", not " + IO[kind].noun);
        return data.items;
      }
      throw new Error("no list found in the file");
    }
    // plain text: prompts separated by a line with only ---, saved chats one link per line
    return kind === "prompts" ? text.split(/^\s*---\s*$/m) : text.split(/\s+/).filter((x) => /^https:\/\//i.test(x));
  }
  async function importList(kind, file) {
    const k = IO[kind];
    let raw;
    try { raw = parseImport(kind, file.name, await file.text()); }
    catch (e) { say("Could not read that file: " + ((e && e.message) || e) + ".", true); return; }
    const list = k.get().slice();
    let added = 0, dup = 0, bad = 0;
    for (const r of raw) {
      const item = k.clean(r);
      if (!item) { bad++; continue; }
      if (list.some((x) => k.same(x, item))) { dup++; continue; }
      list.push(item); added++;
    }
    if (added) { k.set(list); await store.set(k.key, list); }
    const parts = ["Imported " + added + " " + k.noun];
    if (dup) parts.push(dup + " already saved");
    if (bad) parts.push(bad + " not readable");
    say(parts.join(", ") + ".", !added && !dup);
  }
  function ioRow(kind) {
    const pick = el("input", { type: "file", accept: ".json,.txt,application/json,text/plain" });
    pick.style.display = "none";
    pick.addEventListener("change", () => { const f = pick.files && pick.files[0]; pick.value = ""; if (f) importList(kind, f); });
    return el("div", { class: "io" }, [
      el("span", { class: "lab", text: countLabel(kind) }),
      el("button", { type: "button", title: "Add " + IO[kind].noun + " from a .json file (or a .txt file)", onclick: () => pick.click() }, [icon(I.imp, 13), "Import"]),
      el("button", { type: "button", title: "Download your " + IO[kind].noun + " as a .json file", onclick: () => exportList(kind) }, [icon(I.exp, 13), "Export"]),
      pick]);
    function countLabel(x) { const n = IO[x].get().length; return n ? n + " " + IO[x].noun : ""; }
  }

  // ---- Export
  let busy = false;
  async function doExport(format) {
    if (busy) return;
    busy = true; say("Reading the chat…");
    try {
      const chat = await readChat();
      if (!chat) { say("No chat found on this page. Open a conversation first.", true); return; }
      const n = chat.messages.length + " message" + (chat.messages.length === 1 ? "" : "s");
      if (format === "md") { download(fileName(chat.title, "md"), chatMarkdown(chat), "text/markdown"); say("Markdown file downloaded (" + n + ")."); }
      else if (format === "txt") { download(fileName(chat.title, "txt"), chatText(chat), "text/plain"); say("Text file downloaded (" + n + ")."); }
      else if (format === "copy") {
        // a copy can hang when the page is not focused: give up after a moment and say so
        const done = await Promise.race([navigator.clipboard.writeText(chatMarkdown(chat)).then(() => true, () => false), sleep(4000).then(() => false)]);
        if (done) say("Chat copied as Markdown (" + n + ")."); else say("The browser blocked the copy. Click the page and try again.", true);
      }
      else if (format === "pdf") {
        const r = await chrome.runtime.sendMessage({ type: "chat-tools-export", doc: { title: chat.title, site: SITE.name, url: location.href, at: Date.now(), markdown: chatMarkdown(chat),
          messages: chat.messages.map((m) => ({ role: m.role, md: m.md })) } });
        if (r && r.ok) say("Print view opened in a new tab. Choose Save as PDF there.");
        else say("Could not open the print view.", true);
      }
      if (chat.from === "page" && SITE.api) say("Exported what is loaded on the page (" + n + "). Scroll to the top of a long chat first to include everything.");
    } catch (e) {
      say("Export failed: " + ((e && e.message) || e), true);
    } finally { busy = false; }
  }
  function renderExport(body) {
    const opt = (fmt, ic, label, desc) => el("button", { class: "opt", type: "button", onclick: () => doExport(fmt) },
      [el("span", { class: "ic" }, icon(ic, 16)), el("span", { class: "tx" }, [el("b", { text: label }), el("span", { text: desc })]),
        el("span", { class: "go" }, icon(I.chev, 14))]);
    body.appendChild(el("div", { class: "opts" }, [
      opt("md", I.file, "Markdown", "A .md file with headings and code kept"),
      opt("pdf", I.print, "PDF", "Opens a print view: choose Save as PDF"),
      opt("txt", I.text, "Plain text", "A simple .txt file"),
      opt("copy", I.copy, "Copy as Markdown", "Puts the whole chat on your clipboard")
    ]));
  }


  // ---------------------------------------------------------------- quick save (in the chat itself)
  // Two small buttons on the page, both drawn in this script's shadow root and
  // only positioned next to the site's elements (nothing is inserted into the
  // site's own DOM, so the site re-rendering cannot break or duplicate them):
  //   * in the chat box, while it has text: save that text as a prompt
  //   * next to a message, on hover: your message -> Save prompt, a reply -> Pin
  const TURN = ({
    "claude.ai": { sel: '[data-testid="user-message"], .font-claude-response, .font-claude-message, article[aria-label^="Message "], [role="feed"] article',
      role: (n) => (n.matches('[data-testid="user-message"]') || (n.tagName === "ARTICLE" && (n.querySelector('[data-testid="user-message"]') || /^you said/i.test((n.querySelector("h1,h2,h3,h4,h5,h6") || {}).textContent || ""))) ? "user" : "assistant"),
      content: (n) => (n.tagName === "ARTICLE" ? claudeArticleContent(n) : n) },
  })[HOST];

  // The text of one message <article> on claude.ai: its reply/message body without the
  // screen-reader heading ("Claude responded: ..."), the action toolbar and status lines.
  function claudeArticleContent(a) {
    const body = a.querySelector('[data-testid="user-message"], .font-claude-response, .font-claude-message, .standard-markdown, .progressive-markdown');
    if (body) return body;
    const clone = a.cloneNode(true);
    const orig = a.querySelectorAll("*"), copy = clone.querySelectorAll("*");
    for (let i = copy.length - 1; i >= 0; i--) {
      const o = orig[i], c = copy[i];
      const r = o.getBoundingClientRect();
      if (/^H[1-6]$/.test(o.tagName) && (r.width <= 2 || r.height <= 2)) c.remove();   // visually hidden heading
      else if (o.matches('[role="toolbar"], [role="status"], [aria-hidden="true"], button, time')) c.remove();
    }
    return clone;
  }
  // On claude.ai, read a reply from the site's API by its place in the chat ("Message 4 of 6"),
  // so the pin keeps the exact Markdown. Falls back to the page text.
  let apiCache = null;
  async function claudeApiTurn(node, role) {
    const m = node.tagName === "ARTICLE" ? (node.getAttribute("aria-label") || "").match(/(\d+)\D+(\d+)/) : null;
    const id = SITE.chatId && SITE.chatId();
    if (!m || !id || !SITE.api) return null;
    try {
      if (!apiCache || apiCache.id !== id || Date.now() - apiCache.at > 15000) apiCache = { id, at: Date.now(), chat: await SITE.api(id) };
      const list = apiCache.chat && apiCache.chat.messages;
      const i = Number(m[1]) - 1, total = Number(m[2]);
      if (list && list.length === total && list[i] && list[i].role === role) return list[i].md;
    } catch (_) {}
    return null;
  }

  const qsSave = ["M6 3h12v18l-6-4-6 4z", "M12 7v6", "M9 10h6"];   // bookmark with a plus
  function quickBtn(cls, ic, tipText, onClick) {
    const b = el("button", { class: "qb " + cls, type: "button", "aria-label": tipText }, [icon(ic, 15), el("span", { class: "qtip", text: tipText })]);
    b.addEventListener("mousedown", (e) => e.preventDefault());   // keep the chat box focused
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); onClick(); });
    b.style.display = "none";
    wrap.appendChild(b);
    return b;
  }
  const toastEl = el("div", { class: "qtoast", role: "status" });
  toastEl.style.display = "none";
  wrap.appendChild(toastEl);
  let toastTimer = null;
  // Claude Usage Meter's own strip sits just above the chat box. A box (left..right, top..bottom)
  // that would land on it is moved to just above it; returns the top to use.
  function clearOfStrip(left, right, top, bottom) {
    const s = document.getElementById("claude-usage-overlay");
    const r = s ? s.getBoundingClientRect() : null;
    if (!r || !r.width || !r.height) return top;
    if (right <= r.left || left >= r.right || bottom <= r.top - 4 || top >= r.bottom + 4) return top;
    return Math.max(8, r.top - (bottom - top) - 6);
  }
  function toast(anchor, text, isErr) {
    const r = anchor.getBoundingClientRect();
    toastEl.textContent = text;
    toastEl.classList.toggle("err", !!isErr);
    toastEl.style.display = "block";
    const w = toastEl.offsetWidth;
    const tl = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), tt = Math.max(8, r.top - 34);
    toastEl.style.left = tl + "px";
    toastEl.style.top = clearOfStrip(tl, tl + w, tt, tt + toastEl.offsetHeight) + "px";
    // the button's own tooltip would sit on the toast: keep it hidden until the toast goes
    for (const b of wrap.querySelectorAll(".qb.toasting")) b.classList.remove("toasting");
    if (anchor.classList && anchor.classList.contains("qb")) anchor.classList.add("toasting");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.style.display = "none"; anchor.classList && anchor.classList.remove("toasting"); }, 2200);
  }

  async function quickSavePrompt(text, anchor) {
    text = squashLines(text);
    if (!text) return;
    if (prompts.some((p) => p.text === text)) { toast(anchor, "Already in your saved prompts"); return; }
    prompts.unshift({ id: uid(), title: squash(text).slice(0, 48), text, at: Date.now() });
    await store.set(K_PROMPTS, prompts);
    if (open) render();
    toast(anchor, "Saved to Claude Usage Meter prompts");
  }
  async function quickPin(text, anchor) {
    text = squashLines(text);
    if (!text) return;
    const here = location.origin + location.pathname;
    if (pins.some((p) => p.url === here && p.text === text.slice(0, 20000))) { toast(anchor, "Already pinned"); return; }
    pins.unshift({ id: uid(), site: SITE.id, url: here, title: pageTitle(), text: text.slice(0, 20000), at: Date.now() });
    await store.set(K_PINS, pins);
    if (open) render();
    toast(anchor, "Pinned in Claude Usage Meter");
  }

  // ---- 1. in the chat box
  const composerBtn = quickBtn("in-box", qsSave, "Save as prompt (Claude Usage Meter)", () => quickSavePrompt(composerText(), composerBtn));
  const shown = (n) => { const r = n.getBoundingClientRect(); return r.width > 4 && r.height > 4 ? r : null; };
  // The visible chat box around the text field: the nearest ancestor that also holds the
  // site's own buttons (send, attach, mic...), as the text field alone can be one line high.
  function composerBox(c) {
    let n = c;
    for (let i = 0; i < 8 && n.parentElement && n.parentElement !== document.body; i++) {
      n = n.parentElement;
      if (n.tagName === "FORM" || [...n.querySelectorAll("button")].filter(shown).length >= 2) return n;
    }
    return c;
  }
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  function placeComposerBtn() {
    const c = composer();
    const text = c ? composerText() : "";
    const box = c && text ? composerBox(c) : null;
    const r = box ? box.getBoundingClientRect() : null;
    if (!quickSave || !r || r.width < 60 || r.height < 10 || host.style.display === "none") { composerBtn.style.display = "none"; return; }
    if (composerBtn.style.display !== "flex") wrap.classList.toggle("dark", isDark());
    composerBtn.style.display = "flex";
    // on the top edge of the chat box near its right end, moved left past any of the
    // site's own controls (send button, our usage strip...) it would cover
    const S = 28, top = Math.max(4, r.top - 14);
    const scope = box.closest("form") || box.parentElement || box;
    const blockers = [...scope.querySelectorAll('button, [role="button"], a, input, select, [role="radiogroup"]')]
      .map(shown).filter((b) => b && b.bottom > top - 6 && b.top < top + S + 12);   // keep a clear gap above them too
    let left = Math.min(innerWidth - S - 8, r.right - S - 14);
    for (let k = 0; k < 12; k++) {
      const me = { left: left - 4, right: left + S + 4, top, bottom: top + S + 10 };
      const hit = blockers.filter((b) => overlaps(me, b));
      if (!hit.length) break;
      left = Math.min(...hit.map((b) => b.left)) - S - 6;
    }
    if (left < r.left + 8) left = r.right - S - 14;   // nowhere free: keep the corner
    composerBtn.style.left = left + "px";
    composerBtn.style.top = top + "px";
    // its hover tip opens upward from the button's right edge: lift it over the strip too
    const tipTop = top - 6 - 28;
    composerBtn.style.setProperty("--lift", Math.max(0, tipTop - clearOfStrip(left + S - 240, left + S, tipTop, top - 6)) + "px");
  }
  let placeQueued = false;
  const queuePlace = () => { if (placeQueued) return; placeQueued = true; requestAnimationFrame(() => { placeQueued = false; placeComposerBtn(); placeChatBtn(); if (hoverNode) placeMsgBtn(); }); };
  document.addEventListener("input", queuePlace, true);
  document.addEventListener("keyup", queuePlace, true);
  window.addEventListener("scroll", queuePlace, true);
  window.addEventListener("resize", queuePlace);
  setInterval(queuePlace, 1000);   // sent / cleared / page changed

  // ---- 3. "Save this chat" above the round launcher (on a conversation page only)
  const chatBtn = quickBtn("chat-save", I.link, "Save this chat link (Claude Usage Meter)", async () => {
    if (chats.some((c) => c.url === hereUrl())) { ui.tab = "chats"; editing = null; query = ""; toggle(true); return; }
    const before = chats.length;
    await saveThisChat();
    if (chats.length > before) { toast(chatBtn, "Chat link saved in Claude Usage Meter"); placeChatBtn(); }
  });
  let chatBtnState = "";
  function placeChatBtn() {
    if (host.style.display === "none" || open || !SITE.chatId()) { chatBtn.style.display = "none"; return; }
    const saved = chats.some((c) => c.url === hereUrl());
    const state = saved ? "saved" : "new";
    if (state !== chatBtnState) {
      chatBtnState = state;
      chatBtn.classList.toggle("saved", saved);
      const label = saved ? "Chat link saved · click to see your saved chats link" : "Save this chat link (Claude Usage Meter)";
      chatBtn.setAttribute("aria-label", label);
      chatBtn.querySelector(".qtip").textContent = label;
      chatBtn.replaceChild(icon(saved ? ["M5 12.5l4.5 4.5L19 7.5"] : I.link, 15), chatBtn.firstChild);
      wrap.classList.toggle("dark", isDark());
    }
    const lr = launch.getBoundingClientRect();
    if (!lr.width) { chatBtn.style.display = "none"; return; }
    chatBtn.style.display = "flex";
    chatBtn.style.left = (lr.left + lr.width / 2 - 15) + "px";
    chatBtn.style.top = Math.max(6, lr.top - 38) + "px";
  }

  // ---- 2. next to a message, on hover
  let hoverNode = null, hoverRole = null, hideTimer = null;
  const msgBtn = quickBtn("on-msg", qsSave, "", () => {
    if (!hoverNode) return;
    const node = hoverNode, role = hoverRole;
    const content = TURN.content(node);
    const fromPage = role === "user" ? (content.innerText || content.textContent) : toMd(content);
    (HOST === "claude.ai" && node.tagName === "ARTICLE" && role === "assistant" ? claudeApiTurn(node, role) : Promise.resolve(null)).then((md) => {
      if (role === "user") quickSavePrompt(md || fromPage, msgBtn);
      else quickPin(md || fromPage, msgBtn);
    });
  });
  msgBtn.addEventListener("mouseenter", () => clearTimeout(hideTimer));
  msgBtn.addEventListener("mouseleave", () => scheduleHide());
  function setMsgBtnKind(role) {
    const label = role === "user" ? "Save as prompt (Claude Usage Meter)" : "Pin this reply (Claude Usage Meter)";
    msgBtn.setAttribute("aria-label", label);
    msgBtn.querySelector(".qtip").textContent = label;
    msgBtn.replaceChild(icon(role === "user" ? qsSave : I.pin, 15), msgBtn.firstChild);
  }
  function placeMsgBtn() {
    if (!hoverNode || !hoverNode.isConnected || host.style.display === "none") { msgBtn.style.display = "none"; return; }
    const r = hoverNode.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.height < 8) { msgBtn.style.display = "none"; return; }
    msgBtn.style.display = "flex";
    const top = Math.max(6, Math.min(innerHeight - 36, r.top + 2));
    // your message (right-aligned bubble): just left of it; a reply: just right of it,
    // or inside its top-right corner when there is no room
    let left = hoverRole === "user" ? r.left - 36 : r.right + 6;
    if (left < 6 || left > innerWidth - 36) left = r.right - 32;
    msgBtn.style.left = left + "px";
    msgBtn.style.top = top + "px";
  }
  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { hoverNode = null; msgBtn.style.display = "none"; }, 450);
  }
  if (TURN) {
    document.addEventListener("mouseover", (e) => {
      if (host.style.display === "none") return;
      const t = e.target;
      if (t === host || host.contains(t)) { if (hoverNode && e.composedPath()[0] !== msgBtn && !msgBtn.contains(e.composedPath()[0])) scheduleHide(); return; }
      const node = t && t.closest ? t.closest(TURN.sel) : null;
      if (!node) { if (hoverNode) scheduleHide(); return; }
      const role = TURN.role(node);
      if (!role) return;
      clearTimeout(hideTimer);
      if (node !== hoverNode) { hoverNode = node; hoverRole = role; setMsgBtnKind(role); wrap.classList.toggle("dark", isDark()); }
      placeMsgBtn();
    }, { passive: true });
  }

  // ---------------------------------------------------------------- start
  let keeper = null;
  function mount() {
    // this copy itself became orphaned (extension reloaded or removed): take the button away
    let live = false;
    try { live = !!(chrome.runtime && chrome.runtime.id); } catch (_) {}
    if (!live) { host.remove(); guard.remove(); if (keeper) clearInterval(keeper); return; }
    if (!guard.isConnected) (document.head || document.documentElement).appendChild(guard);
    dropOld();
    if (!host.isConnected) (document.body || document.documentElement).appendChild(host);
  }
  function setEnabled(on) {
    host.style.display = on ? "" : "none";
    if (!on) toggle(false);
  }
  const toolsOn = (settings) => !settings || settings.chatTools !== false;
  // The "Save as prompt" button on the chat box has its own switch (settings.chatToolsSavePrompt).
  const savePromptOn = (settings) => !settings || settings.chatToolsSavePrompt !== false;
  let quickSave = true;
  document.addEventListener("cut-chat-tools-open", () => { if (host.style.display !== "none") { ui.tab = "prompts"; editing = null; query = ""; toggle(true); } });

  window.addEventListener("resize", place);
  window.addEventListener("keydown", (e) => {
    if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === "KeyA" && host.style.display !== "none") { e.preventDefault(); toggle(); }
    else if (e.key === "Escape" && open) toggle(false);
  }, true);

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    if (changes[K_PROMPTS]) { prompts = changes[K_PROMPTS].newValue || []; if (!editing) render(); }
    if (changes[K_PINS]) { pins = changes[K_PINS].newValue || []; render(); }
    if (changes[K_CHATS]) { chats = changes[K_CHATS].newValue || []; render(); }
    if (changes[K_STATE]) { quickSave = savePromptOn(changes[K_STATE].newValue); setEnabled(toolsOn(changes[K_STATE].newValue)); placeComposerBtn(); }
  });

  (async () => {
    const [state, savedUi, p, n, jump, ch] = await Promise.all([store.get(K_STATE, null), store.get(K_UI, null), store.get(K_PROMPTS, []), store.get(K_PINS, []), store.get(K_JUMP, null), store.get(K_CHATS, [])]);
    if (savedUi && typeof savedUi === "object") ui = Object.assign(ui, savedUi);
    prompts = Array.isArray(p) ? p : []; pins = Array.isArray(n) ? n : []; chats = Array.isArray(ch) ? ch : [];
    quickSave = savePromptOn(state);
    mount(); place(); setEnabled(toolsOn(state));
    // the page framework may re-create <body>; keep the launcher attached
    keeper = setInterval(mount, 3000);
    // arriving from "open the chat this was pinned in"
    if (jump && Date.now() - jump.at < 60000) {
      store.set(K_JUMP, null);
      const pin = pins.find((x) => x.id === jump.id);
      if (pin && pin.url === location.origin + location.pathname) {
        for (let i = 0; i < 20; i++) { await sleep(1000); if (findOnPage(pin.text)) break; }
      }
    }
  })();
})();
