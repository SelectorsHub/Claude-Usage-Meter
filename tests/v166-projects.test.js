// v1.6.6: the Projects list keeps up with new projects.
// Usage: node tests/v166-projects.test.js <path-to-extension-folder>
const fs = require("fs"), vm = require("vm");
const src = fs.readFileSync(process.argv[2] + "/background.js", "utf8");
const noop = () => {}, ev = () => ({ addListener: noop });
const mk = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body, text: async () => JSON.stringify(body) });
const U = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const P = (n, extra) => ({ uuid: U(n), name: "Project " + n, updated_at: new Date(Date.UTC(2026, 0, 1) + n * 3600e3).toISOString(), ...extra });

function boot(server, store0) {
  const store = Object.assign({}, store0); const calls = [];
  const fetch = async (url) => {
    const u = new URL(url);
    if (u.pathname.endsWith("/api/organizations")) return mk(200, [{ uuid: "ORG", capabilities: ["chat", "claude_pro"] }]);
    const m = u.pathname.match(/\/organizations\/ORG\/projects(?:\/([0-9a-f-]+))?$/);
    if (m) { calls.push(u.pathname.replace(/.*\/projects/, "/projects") + u.search); return server(m[1] || null, u.searchParams); }
    if (/\/organizations\/ORG\/projects_v2$/.test(u.pathname)) {
      const off = Number(u.searchParams.get("offset")), lim = Number(u.searchParams.get("limit"));
      calls.push("v2?offset=" + off);
      const A = []; for (let i = 230; i >= 1; i--) A.push(P(i));
      return mk(200, { data: A.slice(off, off + lim), pagination: { total: 230, limit: lim, offset: off, has_more: off + lim < 230 } });
    }
    if (/\/usage/.test(url)) return mk(200, { limits: [{ kind: "session", percent: 5, resets_at: new Date(Date.now() + 3600e3).toISOString() }] });
    return mk(404, {});
  };
  const chrome = {
    runtime: { onMessage: { addListener: (f) => (chrome._m = f) }, onInstalled: ev(), onStartup: ev(), getURL: (p) => p, setUninstallURL: noop, getManifest: () => ({ version: "1.6.6" }), lastError: null },
    storage: { local: {
      get: async (k) => { const ks = typeof k === "string" ? [k] : Array.isArray(k) ? k : Object.keys(k || {}); const o = {}; for (const x of ks) if (x in store) o[x] = JSON.parse(JSON.stringify(store[x])); return o; },
      set: async (o) => { for (const k in o) store[k] = JSON.parse(JSON.stringify(o[k])); }, remove: async () => {}, onChanged: ev() } },
    alarms: { create: async () => {}, clear: async () => {}, get: async () => null, onAlarm: ev() },
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}, setTitle: async () => {}, setBadgeTextColor: async () => {} },
    notifications: { create: (i, o, cb) => cb && cb(i), onClicked: ev(), onClosed: ev(), onButtonClicked: ev(), getPermissionLevel: (cb) => cb && cb("granted") },
    cookies: { onChanged: ev(), getAllCookieStores: async () => [{ id: "0", tabIds: [1] }], get: async () => ({ value: "ORG" }) },
    tabs: { query: async () => [{ id: 1, url: "https://claude.ai/new", incognito: false }], get: async () => ({ id: 1, url: "https://claude.ai/new" }), create: async (o) => { chrome._tab = o; return {}; }, onActivated: ev(), onUpdated: ev(), sendMessage: (i, m, cb) => cb && cb() },
  };
  const ctx = { chrome, fetch, console: { log: noop, info: noop, warn: noop, error: console.error, debug: noop }, setTimeout, clearTimeout, setInterval, Date, URL, importScripts: noop, self: {} };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const send = (m, sender) => new Promise((res) => { const r = chrome._m(m, sender || { tab: { id: 1, index: 3, url: "https://claude.ai/new" }, url: "https://claude.ai/new" }, res); if (r !== true) setTimeout(res, 30); });
  return { store, calls, send, chrome, wait: (ms) => new Promise((r) => setTimeout(r, ms)) };
}
let f = 0; const ok = (n, c, x) => { console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); if (!c) f++; };
const names = (r) => (r && r.projects || []).map((p) => p.name);

(async () => {
  // A. the list is asked for the way claude.ai's own picker asks
  let t = boot((one, q) => mk(200, [P(1), P(2), P(3)]));
  await t.wait(60);
  let r = await t.send({ type: "get-projects", force: true });
  ok("A1 one request, in claude.ai's own form", t.calls.join(" ") === "/projects?include_harmony_projects=true&limit=200", t.calls);
  ok("A2 newest first", names(r).join() === "Project 3,Project 2,Project 1", names(r));

  // B. 200 or more projects: the rest comes from projects_v2, page by page
  const all = []; for (let i = 1; i <= 230; i++) all.push(P(i));
  t = boot((one, q) => mk(200, all.slice(30, 230)));          // the 200 newest... but not the 30 oldest
  await t.wait(60);
  r = await t.send({ type: "get-projects", force: true });
  ok("B1 at the 200 cap the list is completed from projects_v2 (230 of 230)", r.ok && r.projects.length === 230, r.projects && r.projects.length);
  ok("B2 v2 was paged until has_more was false", t.calls.filter((c) => c.startsWith("v2")).join(" ") === "v2?offset=0 v2?offset=100 v2?offset=200", t.calls);

  // C. claude.ai refuses that form one day: the plain list still works
  t = boot((one, q) => (q.has("include_harmony_projects") ? mk(400, { type: "error" }) : mk(200, [P(1), P(2)])));
  await t.wait(60);
  r = await t.send({ type: "get-projects", force: true });
  ok("C1 form refused: plain list used", r.ok && r.projects.length === 2 && t.calls.join(" ") === "/projects?include_harmony_projects=true&limit=200 /projects", t.calls);

  // D. no projects at all
  t = boot(() => mk(200, []));
  await t.wait(60);
  r = await t.send({ type: "get-projects", force: true });
  ok("D1 empty list: one request, still ok", r.ok && r.projects.length === 0 && t.calls.length === 1, t.calls);

  // E. a project just created that the list doesn't return yet
  const fresh = P(99, { name: "Brand new project" });
  t = boot((one, q) => (one ? (one === U(99) ? mk(200, fresh) : mk(404, {})) : mk(200, q.has("offset") ? [] : [P(1), P(2)])));
  await t.wait(60);
  r = await t.send({ type: "get-projects" });
  ok("E1 before: 2 projects", names(r).length === 2, names(r));
  await t.send({ type: "project-seen", uuid: U(99) });
  r = await t.send({ type: "get-projects" });       // NOT forced: the cache must have been dropped
  ok("E2 the project you are on is added, and first", names(r)[0] === "Brand new project" && r.projects.length === 3, names(r));
  ok("E3 it was looked up by itself", t.calls.includes("/projects/" + U(99)), t.calls);
  const n0 = t.calls.length;
  await t.send({ type: "project-seen", uuid: U(1) });   // already in the list
  r = await t.send({ type: "get-projects" });
  ok("E4 a project the list already has costs nothing", t.calls.length === n0 && r.cached === true, t.calls.slice(n0));

  // F. a project you were on that has since been deleted, and one that was archived
  t = boot((one, q) => (one ? (one === U(7) ? mk(404, {}) : mk(200, P(8, { archived_at: "2026-12-01T00:00:00Z" }))) : mk(200, q.has("offset") ? [] : [P(1)])),
    { projects_seen: { [U(7)]: { org: "ORG", at: 5 }, [U(8)]: { org: "ORG", at: 6 }, [U(50)]: { org: "OTHER-ORG", at: 7 } } });
  await t.wait(60);
  r = await t.send({ type: "get-projects", force: true });
  ok("F1 deleted and archived projects are not listed", names(r).join() === "Project 1", names(r));
  ok("F2 ...and are forgotten; another account's is kept, not asked for", !t.store.projects_seen[U(7)] && !t.store.projects_seen[U(8)] && !!t.store.projects_seen[U(50)] && !t.calls.includes("/projects/" + U(50)), { s: t.store.projects_seen, c: t.calls });
  const n1 = t.calls.length;
  r = await t.send({ type: "get-projects", force: true });
  ok("F3 no repeat lookups next time", t.calls.length - n1 === 1, t.calls.slice(n1));

  // G. a bad uuid is ignored
  await t.send({ type: "project-seen", uuid: "../../etc" });
  ok("G1 only real project ids are recorded", Object.keys(t.store.projects_seen).every((k) => /^[0-9a-f-]{36}$/.test(k)), Object.keys(t.store.projects_seen));

  // H. chat tools: Export > PDF opens the print view next to the chat
  const doc = { title: "My chat", url: "https://claude.ai/chat/x", at: 1, markdown: "# My chat\n", messages: [{ role: "user", md: "hi" }, { role: "assistant", md: "hello" }] };
  r = await t.send({ type: "chat-tools-export", doc }, { tab: { id: 1, index: 3 }, url: "https://claude.ai/chat/x" });
  const key = Object.keys(t.store).find((k) => k.startsWith("chat_tools_export:"));
  ok("H1 print view opened beside the chat, chat parked for it", r && r.ok && key && t.chrome._tab && t.chrome._tab.url === "chat-tools/export.html#" + key.split(":")[1] && t.chrome._tab.index === 4 && t.store[key].messages.length === 2, { r, key, tab: t.chrome._tab });
  r = await t.send({ type: "chat-tools-export", doc }, { tab: { id: 1, index: 3 }, url: "https://evil.example/" });
  ok("H2 only claude.ai pages may ask for it", r && r.ok === false, r);
  const st = await t.send({ type: "get-state" });
  ok("H3 chat tools are on by default", st && st.settings && st.settings.chatTools === true, st && st.settings && st.settings.chatTools);

  console.log(f ? `\nRESULT: FAIL (${f})` : "\nRESULT: PASS - projects list keeps up; print view");
  process.exit(f ? 1 : 0);
})();
