// v1.6.2: a locked-out Free account keeps Session at 100% across the per-minute refresh.
// Usage: node tests/v162-lockout.test.js <path-to-extension-folder>
const fs = require("fs"), vm = require("vm");
const src = fs.readFileSync(process.argv[2] + "/background.js", "utf8");
let offset = 0;
const RealDate = Date;
class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + offset); } static now() { return RealDate.now() + offset; } }
const H = 3600e3, store = {}, noop = () => {}, ev = () => ({ addListener: noop });
const mk = (status, body) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) });
const FREE = { five_hour: null, seven_day: null, seven_day_opus: null, extra_usage: null, limits: [] };
const fetch = async (url) => {
  if (url.endsWith("/api/organizations")) return mk(200, [{ uuid: "ORG", capabilities: ["chat"] }]);
  if (/\/usage/.test(url)) return mk(200, FREE);
  return mk(404, {});
};
const chrome = {
  runtime: { onMessage: { addListener: (f) => (chrome._m = f) }, onInstalled: ev(), onStartup: ev(), getURL: (p) => p, setUninstallURL: noop, getManifest: () => ({ version: "1.6.2" }), lastError: null },
  storage: { local: {
    get: async (k) => { const ks = typeof k === "string" ? [k] : Array.isArray(k) ? k : Object.keys(k || {}); const o = {}; for (const x of ks) if (x in store) o[x] = JSON.parse(JSON.stringify(store[x])); return o; },
    set: async (o) => { for (const k in o) store[k] = JSON.parse(JSON.stringify(o[k])); }, remove: async () => {}, onChanged: ev() } },
  alarms: { create: async () => {}, clear: async () => {}, get: async () => null, onAlarm: ev() },
  action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}, setTitle: async () => {}, setBadgeTextColor: async () => {} },
  notifications: { create: (i, o, cb) => cb && cb(i), onClicked: ev(), onClosed: ev(), onButtonClicked: ev(), getPermissionLevel: (cb) => cb && cb("granted") },
  cookies: { onChanged: ev(), getAllCookieStores: async () => [{ id: "0", tabIds: [1] }], get: async () => ({ value: "ORG" }) },
  tabs: { query: async () => [{ id: 1, url: "https://claude.ai/chat/a", incognito: false }], get: async () => ({ id: 1, url: "https://claude.ai/chat/a" }), create: async () => ({}), onActivated: ev(), onUpdated: ev(), sendMessage: (i, m, cb) => cb && cb() },
};
const ctx = { chrome, fetch, console: { log: noop, info: noop, warn: noop, error: console.error, debug: noop }, setTimeout, clearTimeout, setInterval, Date: FakeDate, URL, importScripts: noop, self: {} };
vm.createContext(ctx); vm.runInContext(src, ctx);
const run = (c) => vm.runInContext(c, ctx);
const send = (m) => new Promise((res) => { const r = chrome._m(m, { tab: { id: 1, url: "https://claude.ai/chat/a" } }, res); if (r !== true) setTimeout(res, 30); });
const usage = () => store["org:ORG:usage_state"] || {};
let f = 0; const ok = (n, c, x) => { console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); if (!c) f++; };
(async () => {
  await new Promise((r) => setTimeout(r, 40));
  await run("pollAll()"); await new Promise((r) => setTimeout(r, 30));
  ok("Free account recognised", usage().unmetered === true, usage());
  const resetAt = new RealDate(FakeDate.now() + 2.2 * H).toISOString();
  await send({ type: "sse-message-limit", payload: { kind: "message_limit", remaining: 0, reached: true, resetsAt: resetAt, windows: null, orgId: "ORG" } });
  await new Promise((r) => setTimeout(r, 60));
  ok("lockout: Session pinned at 100%", usage().session && usage().session.percent === 100, usage().session);
  for (let i = 0; i < 3; i++) { offset += 60e3; await run("pollAll()"); await new Promise((r) => setTimeout(r, 30)); }
  ok("...still 100% after three per-minute Free refreshes", usage().session && usage().session.percent === 100 && usage().messagesRemaining === 0, { s: usage().session, left: usage().messagesRemaining });
  offset += 2.3 * H; await run("pollAll()"); await new Promise((r) => setTimeout(r, 30));
  ok("after the reset: pin and '0 left' both cleared", !usage().session && usage().messagesRemaining == null, { s: usage().session, left: usage().messagesRemaining });
  console.log(f ? `\nRESULT: FAIL (${f})` : "\nRESULT: PASS - Free lockout holds");
  process.exit(f ? 1 : 0);
})();
