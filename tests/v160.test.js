// v1.6.0: one project's chats - the project endpoint first, the filtered full list as fallback.
// Usage: node tests/v160.test.js <path-to-extension-folder>
const fs = require("fs"), vm = require("vm");
const src = fs.readFileSync(process.argv[2] + "/background.js", "utf8");
const P = "019e2229-07c9-74f3-8077-51306cd951e8", OTHER = "11111111-1111-4111-8111-111111111111";
let projectStatus = 200, calls = [];
const convo = (i, project) => ({ uuid: `c${i}`, name: `chat ${i}`, updated_at: new Date(Date.now() - i * 1e6).toISOString(), project_uuid: project });
const mk = (status, body) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) });
const fetch = async (url) => {
  calls.push(url.replace(/https:\/\/claude\.ai\/api\/organizations\/[^/]+/, ""));
  if (/\/projects\/[^/]+\/conversations/.test(url)) {
    if (projectStatus !== 200) return mk(projectStatus, { type: "error" });
    const off = +(/offset=(\d+)/.exec(url) || [0, 0])[1];
    const all = Array.from({ length: 130 }, (_, i) => convo(i, undefined));   // no project field: endpoint implies it
    return mk(200, all.slice(off, off + 100));
  }
  if (/\/chat_conversations\?/.test(url)) {
    const off = +(/offset=(\d+)/.exec(url) || [0, 0])[1];
    if (off) return mk(200, []);
    return mk(200, [convo(1, P), convo(2, OTHER), convo(3, P), convo(4, null)]);
  }
  if (url.endsWith("/api/organizations")) return mk(200, [{ uuid: "ORG", capabilities: ["chat"] }]);
  return mk(404, {});
};
const noop = () => {}, ev = () => ({ addListener: noop });
const chrome = {
  runtime: { onMessage: { addListener: (f) => (chrome._m = f) }, onInstalled: ev(), onStartup: ev(), getURL: (p) => p, setUninstallURL: noop, getManifest: () => ({ version: "1.6.0" }) },
  storage: { local: { get: async () => ({}), set: async () => {}, remove: async () => {}, onChanged: ev() } },
  alarms: { create: async () => {}, clear: async () => {}, get: async () => null, onAlarm: ev() },
  action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}, setTitle: async () => {}, setBadgeTextColor: async () => {} },
  notifications: { create: noop, onClicked: ev(), onClosed: ev(), onButtonClicked: ev(), getPermissionLevel: (cb) => cb && cb("granted") },
  cookies: { onChanged: ev(), getAllCookieStores: async () => [{ id: "0", tabIds: [1] }], get: async () => ({ value: "ORG" }) },
  tabs: { query: async () => [], get: async () => ({}), create: async () => ({}), onActivated: ev(), onUpdated: ev(), sendMessage: noop },
};
const ctx = { chrome, fetch, console: { log: noop, info: noop, warn: noop, error: console.error, debug: noop }, setTimeout, clearTimeout, setInterval, Date, URL, importScripts: noop, self: {} };
vm.createContext(ctx); vm.runInContext(src, ctx);
const ask = (m) => new Promise((res) => chrome._m(m, {}, res));
let fails = 0;
const check = (n, ok, x) => { console.log((ok ? "PASS " : "FAIL ") + n + (ok ? "" : "  " + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  await new Promise((r) => setTimeout(r, 30));
  let r = await ask({ type: "get-project-conversations", projectUuid: P });
  check("project endpoint: all 130 chats across two pages", r.ok && r.source === "project" && r.conversations.length === 130, { ok: r.ok, src: r.source, n: r.conversations && r.conversations.length });
  check("newest first", r.conversations[0].uuid === "c0");
  calls = [];
  r = await ask({ type: "get-project-conversations", projectUuid: P });
  check("second ask within 45 s is cached", r.cached && calls.length === 0, calls);

  projectStatus = 404;
  r = await ask({ type: "get-project-conversations", projectUuid: OTHER, force: true });
  check("endpoint refused -> filtered from the full list", r.ok && r.source === "filtered" && r.conversations.map((c) => c.uuid).join() === "c2", r);
  r = await ask({ type: "get-project-conversations", projectUuid: P, force: true });
  check("...only that project's chats", r.ok && r.conversations.map((c) => c.uuid).join() === "c1,c3", r);
  r = await ask({ type: "get-project-conversations", projectUuid: "../../etc" });
  check("a non-uuid project is refused, no request made", !r.ok && r.error === "bad_project");
  console.log(fails ? `\nRESULT: FAIL (${fails})` : "\nRESULT: PASS - project chat list");
  process.exit(fails ? 1 : 0);
})();
