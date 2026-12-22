# Builds chat-tools/chat-tools.js for Claude Usage Meter from AI Usage Meter's tools/tools.js (v1.2.0):
# Claude only, no plans and no limits, Claude Usage Meter's name, logo, colours and storage keys.
import sys, io, re
src_path, meter = sys.argv[1], sys.argv[2]
L = io.open(src_path, encoding="utf-8").read().split("\n")
def expect(n, starts):                      # 1-based line number
    assert L[n-1].strip().startswith(starts), (n, L[n-1][:80])
def cut(a, b, new=None):                    # replace lines a..b (1-based, inclusive)
    L[a-1:b] = (new.split("\n") if new is not None else [])

# ---- logo: Claude Usage Meter's own mark, from icons/usage-meter-logo.svg
svg = io.open(meter + "/icons/usage-meter-logo.svg", encoding="utf-8").read()
spark = re.search(r'<g transform="([^"]+)">\s*<path fill="#FFFFFF" d="([^"]+)"', svg)
arcs = re.findall(r'<path d="([^"]+)" stroke="url\(#(gray|orange)\)"', svg)
poly = re.search(r'<polygon points="([^"]+)"', svg).group(1)
circ = re.search(r'<circle cx="([^"]+)" cy="([^"]+)" r="([^"]+)"', svg).groups()
assert spark and len(arcs) == 2
arc = {k: d for d, k in arcs}
LOGO = '''  let logoN = 0;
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
      mk("path", { d: "%s", stroke: "url(#" + gid("g") + ")", "stroke-width": "40.96", fill: "none" }),
      mk("path", { d: "%s", stroke: coral, "stroke-width": "40.96", fill: "none" }),
      mk("polygon", { points: "%s", fill: coral, stroke: coral, "stroke-width": "3", "stroke-linejoin": "round" }),
      mk("circle", { cx: "%s", cy: "%s", r: "%s", fill: coral }),
      mk("g", { transform: "%s" }, [mk("path", { fill: "#FFFFFF", d: "%s" })])]);
  }''' % (arc["gray"], arc["orange"], poly, circ[0], circ[1], circ[2], spark.group(1), spark.group(2))

HEADER = '''// chat-tools/chat-tools.js - Claude Usage Meter chat tools (v1.6.6): saved prompts,
// pinned replies, saved chat links and chat export.
//
// Brought over from AI Usage Meter's tools/tools.js (v1.2.0), for claude.ai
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
// AI Usage Meter.
//
// Runs in the same content-script entry as content-script.js, after it. All of
// it lives in one closed-off function and its own shadow root, so nothing here
// touches the meter.'''

# ---- whole blocks, bottom to top (line numbers of the v1.2.0 file)
expect(1172, "// Free plan at its limit"); expect(1177, "}");                         cut(1172, 1177)
expect(1105, '"chatgpt.com"'); expect(1111, '"grok.com"');                            cut(1105, 1111)
expect(1100, "// Both follow the plan limits");                                       cut(1100, 1100)
expect(1078, "const opt = (fmt, ic, label, desc) => {"); expect(1083, "};")
cut(1078, 1083, '''    const opt = (fmt, ic, label, desc) => el("button", { class: "opt", type: "button", onclick: () => doExport(fmt) },
      [el("span", { class: "ic" }, icon(ic, 16)), el("span", { class: "tx" }, [el("b", { text: label }), el("span", { text: desc })]),
        el("span", { class: "go" }, icon(I.chev, 14))]);''')
expect(728, "// ---- Plan"); expect(768, "const lockedOut");                           cut(728, 769)
expect(628, "// The launcher shows the AI Usage Meter logo"); expect(656, "}")
cut(628, 656, '''  // The launcher shows the Claude Usage Meter logo (same art as icons/usage-meter-logo.svg) so
  // people can tell which extension added it, and a hover/focus tooltip that says what it does.
  // Each copy of the logo needs its own gradient ids: the launcher and the panel header both
  // draw it, and url(#id) resolves to the first match in the shadow root.
''' + LOGO)
expect(570, ".plan{"); expect(588, ".opt.locked");                                     cut(570, 588)
expect(497, ".wrap.dark .head .logo g path");                                          cut(497, 497)
expect(319, "async function chatgptChat"); expect(344, "}");                           cut(319, 345)
expect(273, "// grok.com: GET"); expect(317, "const grokContent");                     cut(273, 318)
expect(65, '"chatgpt.com": {'); expect(94, "}"); expect(95, "})[HOST];");              cut(65, 94)
expect(49, "const K_PROMPTS")
cut(49, 49, '''  const K_PROMPTS = "chat_tools_prompts", K_PINS = "chat_tools_pins", K_UI = "chat_tools_ui", K_JUMP = "chat_tools_jump",
    K_STATE = "settings", K_CHATS = "chat_tools_chats";''')
expect(33, "// Until"); expect(47, "const openPlans");                                 cut(33, 48)
expect(30, "if (window.__aumTools)"); cut(30, 31, "  if (window.__cumChatTools) return;\n  window.__cumChatTools = true;\n")
expect(28, "(function () {"); cut(1, 27, HEADER)
s = "\n".join(L)

def sub(old, new, count=1):
    global s
    assert s.count(old) == count, (s.count(old), old[:90])
    s = s.replace(old, new)
def rsub(pattern, new, count):
    global s
    s, n = re.subn(pattern, new, s, flags=re.M)
    assert n == count, (n, pattern)

# ---- no limits: every "is this allowed" check, count line and upgrade card goes
sub('onclick: () => { if (!allowed.addPrompt(prompts.length)) { lockedOut("prompts"); return; } editing', 'onclick: () => { editing')
rsub(r'^\s*if \(!allowed\.\w+\([^)]*\)\) \{ (?:lockedOut|showLimit)\([^)]*\); return; \}\n', '', 8)
rsub(r'^\s*const q[pnc] = quota\([^\n]*\n\s*if \(q[pnc]\) body\.appendChild\(q[pnc]\);\n', '', 3)
rsub(r'^\s*can: \(n\) => allowed\.\w+\(n\),\n', '', 2)
sub('let added = 0, dup = 0, skipped = 0, bad = 0;', 'let added = 0, dup = 0, bad = 0;')
sub('      if (!k.can(list.length)) { skipped++; continue; }\n', '')
sub('    if (skipped) parts.push(skipped + " over the Free plan limit");\n    if (skipped) upsell = kind;\n', '')
sub('        else if (r && r.locked) lockedOut("pdf");\n', '')
sub('      planChip(),\n', '')
sub('    if (upsell) body.appendChild(upsellCard(upsell));\n', '')
sub('let open = false, flash = null, editing = null, query = "", upsell = null;', 'let open = false, flash = null, editing = null, query = "";')
sub('editing = null; query = ""; upsell = null; ', 'editing = null; query = ""; ', 2)
sub('    if (changes[K_PLAN]) { setPlan(changes[K_PLAN].newValue); if (upsell && plan.tier !== "free") upsell = null; render(); }\n', '')
sub('const [state, savedUi, p, n, jump, pl, ch] = await Promise.all([store.get(K_STATE, null), store.get(K_UI, null), store.get(K_PROMPTS, []), store.get(K_PINS, []), store.get(K_JUMP, null), store.get(K_PLAN, null), store.get(K_CHATS, [])]);\n    setPlan(pl);\n',
    'const [state, savedUi, p, n, jump, ch] = await Promise.all([store.get(K_STATE, null), store.get(K_UI, null), store.get(K_PROMPTS, []), store.get(K_PINS, []), store.get(K_JUMP, null), store.get(K_CHATS, [])]);\n')

# ---- on / off is settings.chatTools; "Try it" on the What's new card opens the panel
sub('const toolsOn = (state) => !state || state.tools !== false;',
    'const toolsOn = (settings) => !settings || settings.chatTools !== false;\n'
    '  document.addEventListener("cut-chat-tools-open", () => { if (host.style.display !== "none") { ui.tab = "prompts"; editing = null; query = ""; toggle(true); } });')

# ---- settings.chatToolsSavePrompt: the "Save as prompt" button on the chat box can be hidden by itself
sub('if (!r || r.width < 60 || r.height < 10 || host.style.display === "none") { composerBtn.style.display = "none"; return; }',
    'if (!quickSave || !r || r.width < 60 || r.height < 10 || host.style.display === "none") { composerBtn.style.display = "none"; return; }')
sub('    if (changes[K_STATE]) setEnabled(toolsOn(changes[K_STATE].newValue));',
    '    if (changes[K_STATE]) { quickSave = savePromptOn(changes[K_STATE].newValue); setEnabled(toolsOn(changes[K_STATE].newValue)); placeComposerBtn(); }')
sub('    mount(); place(); setEnabled(toolsOn(state));', '    quickSave = savePromptOn(state);\n    mount(); place(); setEnabled(toolsOn(state));')
sub('  document.addEventListener("cut-chat-tools-open"',
    '  // The "Save as prompt" button on the chat box has its own switch (settings.chatToolsSavePrompt).\n'
    '  const savePromptOn = (settings) => !settings || settings.chatToolsSavePrompt !== false;\n'
    '  let quickSave = true;\n'
    '  document.addEventListener("cut-chat-tools-open"')

# ---- the print view is opened by the background (a content script cannot open an extension page)
sub('chrome.runtime.sendMessage({ __aumTools: "openExport", doc:', 'chrome.runtime.sendMessage({ type: "chat-tools-export", doc:')

# ---- the quick buttons must sit UNDER the open panel, not on top of it (the chat box often runs under the panel)
sub("align-items:center;justify-content:center;z-index:2147483000;box-shadow:0 2px 8px", "align-items:center;justify-content:center;z-index:2147482990;box-shadow:0 2px 8px")

# ---- the usage strip sits right above the chat box, exactly where the Save-prompt button's messages
#      landed (seen live: "Already in your saved prompts" printed over the strip, and see-through in the
#      dark theme). Messages get a solid background and are lifted clear of the strip; so is the hover tip.
sub(""".qtoast{position:fixed;z-index:2147483001;padding:6px 10px;border-radius:8px;font-size:12px;font-weight:500;white-space:nowrap;
  background:var(--okbg);color:var(--ok);border:1px solid var(--line);box-shadow:0 4px 14px rgba(0,0,0,.15)}
.qtoast.err{background:var(--errbg);color:var(--danger)}""",
""".qtoast{position:fixed;z-index:2147483001;padding:6px 10px;border-radius:8px;font-size:12px;font-weight:500;white-space:nowrap;
  background:linear-gradient(var(--okbg),var(--okbg)),var(--bg);color:var(--ok);border:1px solid var(--line);box-shadow:0 4px 14px rgba(0,0,0,.15)}
.qtoast.err{background:linear-gradient(var(--errbg),var(--errbg)),var(--bg);color:var(--danger)}""")
sub(".qtip{position:absolute;bottom:calc(100% + 6px);right:0;", ".qtip{position:absolute;bottom:calc(100% + 6px + var(--lift,0px));right:0;")
sub("""  function toast(anchor, text, isErr) {
    const r = anchor.getBoundingClientRect();""", """  // Claude Usage Meter's own strip sits just above the chat box. A box (left..right, top..bottom)
  // that would land on it is moved to just above it; returns the top to use.
  function clearOfStrip(left, right, top, bottom) {
    const s = document.getElementById("claude-usage-overlay");
    const r = s ? s.getBoundingClientRect() : null;
    if (!r || !r.width || !r.height) return top;
    if (right <= r.left || left >= r.right || bottom <= r.top - 4 || top >= r.bottom + 4) return top;
    return Math.max(8, r.top - (bottom - top) - 6);
  }
  function toast(anchor, text, isErr) {
    const r = anchor.getBoundingClientRect();""")
sub("""    toastEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    toastEl.style.top = Math.max(8, r.top - 34) + "px";""", """    const tl = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), tt = Math.max(8, r.top - 34);
    toastEl.style.left = tl + "px";
    toastEl.style.top = clearOfStrip(tl, tl + w, tt, tt + toastEl.offsetHeight) + "px";""")
sub("""    composerBtn.style.left = left + "px";
    composerBtn.style.top = top + "px";""", """    composerBtn.style.left = left + "px";
    composerBtn.style.top = top + "px";
    // its hover tip opens upward from the button's right edge: lift it over the strip too
    const tipTop = top - 6 - 28;
    composerBtn.style.setProperty("--lift", Math.max(0, tipTop - clearOfStrip(left + S - 240, left + S, tipTop, top - 6)) + "px");""")

# ---- claude.ai always has an API to read the chat from: the page-only hint (written for Gemini) goes
sub('    if (!SITE.api) body.appendChild(el("div", { class: "hint" }, [icon(I.info, 13), "On Gemini the export covers the messages loaded on the page. For a long chat, scroll to the top first."]));\n', '')

# ---- a failed save must not pass silently (Chrome keeps an extension's storage to 10 MB)
sub("    set: (key, value) => chrome.storage.local.set({ [key]: value }).catch(() => {})\n  };",
    """    set: (key, value) => chrome.storage.local.set({ [key]: value }).catch(() => { saveFailed(); })
  };
  // Nothing is capped here, but the browser caps what an extension may keep (10 MB in Chrome).
  // If a save is refused, say so instead of letting it look saved.
  function saveFailed() {
    try { toast(launch, "Could not save: the browser's storage for this extension is full. Remove a few pins or prompts.", true); } catch (_) {}
  }""")

# ---- names, ids, wording
sub('"Save a prompt once and reuse it on Claude, ChatGPT, Gemini and Grok."', '"Save a prompt once and reuse it in any Claude chat."')
sub('"Save links to the chats you come back to, from Claude, ChatGPT, Gemini and Grok, and open them in one click."', '"Save links to the chats you come back to and open them in one click."')
sub('download("ai-usage-meter-" + kind', 'download("claude-usage-meter-" + kind')
s = s.replace("AI Usage Meter", "Claude Usage Meter")
s = s.replace("aum-tools-host", "cum-chat-tools-host").replace("data-aum-gen", "data-cum-gen").replace("data-aum-guard", "data-cum-guard").replace("aumt-", "cumt-")

# ---- colours: Claude Usage Meter's coral instead of AI Usage Meter's orange
for a, b in [("rgba(242,154,0,", "rgba(217,119,87,"), ("rgba(245,166,35,", "rgba(224,138,109,"), ("#f29a00", "#d97757"), ("#f5a623", "#e08a6d"),
             ("#8a4f00", "#9c4a2f"), ("#ffc56b", "#f2b09a")]:
    assert a in s, a
    s = s.replace(a, b)

left = re.findall(r'\b(allowed|lockedOut|showLimit|upsell\w*|quota|planChip|setPlan|K_PLAN|openPlans|aum|grokChat|chatgptChat|GROK_\w+|plan\.)', s)
assert not left, left
io.open(meter + "/chat-tools/chat-tools.js", "w", encoding="utf-8", newline="\n").write(s)
print("chat-tools.js written:", len(s.split("\n")), "lines")
