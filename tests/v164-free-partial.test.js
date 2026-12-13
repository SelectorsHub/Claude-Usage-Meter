// v1.6.4: a Free account whose /usage reports the weekly limit only still gets
// its Session from Claude's replies; paid plans are read exactly as before.
// Usage: node tests/v164-free-partial.test.js <path-to-extension-folder>
const fs = require("fs"), vm = require("vm");
const src = fs.readFileSync(process.argv[2] + "/background.js", "utf8");
const noop = () => {}, ev = () => ({ addListener: noop });
const mk = (status, body) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) });
const H = 3600e3, iso = (ms) => new Date(Date.now() + ms).toISOString(), sec = (ms) => Math.round((Date.now() + ms) / 1000);

function boot(orgRecord, usageBody) {
  const store = {}; const state = { usageBody, orgCalls: 0 };
  const fetch = async (url) => {
    if (url.endsWith("/api/organizations")) { state.orgCalls++; return mk(200, [{ uuid: "ORG", ...orgRecord }]); }
    if (/\/usage/.test(url)) return mk(200, state.usageBody);
    return mk(404, {});
  };
  const chrome = {
    runtime: { onMessage: { addListener: (f) => (chrome._m = f) }, onInstalled: ev(), onStartup: ev(), getURL: (p) => p, setUninstallURL: noop, getManifest: () => ({ version: "1.6.4" }), lastError: null },
    storage: { local: {
      get: async (k) => { const ks = typeof k === "string" ? [k] : Array.isArray(k) ? k : Object.keys(k || {}); const o = {}; for (const x of ks) if (x in store) o[x] = JSON.parse(JSON.stringify(store[x])); return o; },
      set: async (o) => { for (const k in o) store[k] = JSON.parse(JSON.stringify(o[k])); }, remove: async () => {}, onChanged: ev() } },
    alarms: { create: async () => {}, clear: async () => {}, get: async () => null, onAlarm: ev() },
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}, setTitle: async () => {}, setBadgeTextColor: async () => {} },
    notifications: { create: (i, o, cb) => cb && cb(i), onClicked: ev(), onClosed: ev(), onButtonClicked: ev(), getPermissionLevel: (cb) => cb && cb("granted") },
    cookies: { onChanged: ev(), getAllCookieStores: async () => [{ id: "0", tabIds: [1] }], get: async () => ({ value: "ORG" }) },
    tabs: { query: async () => [{ id: 1, url: "https://claude.ai/chat/a", incognito: false }], get: async () => ({ id: 1, url: "https://claude.ai/chat/a" }), create: async () => ({}), onActivated: ev(), onUpdated: ev(), sendMessage: (i, m, cb) => cb && cb() },
  };
  const ctx = { chrome, fetch, console: { log: noop, info: noop, warn: noop, error: console.error, debug: noop }, setTimeout, clearTimeout, setInterval, Date, URL, importScripts: noop, self: {} };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  return {
    state, store, wait,
    poll: async () => { await vm.runInContext("pollAll()", ctx); await wait(40); },
    send: (m) => new Promise((res) => { const r = chrome._m(m, { tab: { id: 1, url: "https://claude.ai/chat/a" } }, res); if (r !== true) setTimeout(res, 30); }),
    usage: () => store["org:ORG:usage_state"] || {},
    err: () => store["last_error"],
  };
}
const reply = (s, w) => ({ type: "sse-message-limit", payload: { kind: "message_limit", reached: false, resetsAt: null, orgId: "ORG",
  windows: { "5h": { status: "within_limit", resets_at: sec(4 * H), utilization: s }, "7d": { status: "within_limit", resets_at: sec(100 * H), utilization: w } } } });
const WEEKLY_ONLY = (p) => ({ five_hour: null, seven_day: null, extra_usage: null,
  limits: [{ kind: "weekly_all", percent: p, resets_at: iso(100 * H) }] });

let f = 0; const ok = (n, c, x) => { console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(x))); if (!c) f++; };
(async () => {
  // --- A. Free, /usage reports weekly only -------------------------------
  let t = boot({ capabilities: ["chat"], rate_limit_tier: "default_claude_ai", raven_type: null }, WEEKLY_ONLY(12));
  await t.wait(40); await t.poll();
  let u = t.usage();
  ok("A1 Free + weekly-only /usage: treated as Free", u.unmetered === true && u.partial === true, u);
  ok("A2 weekly comes from /usage (12%)", u.weekly && u.weekly.percent === 12 && u.weekly.apiField !== "sse[7d]", u.weekly);
  ok("A3 no session before a reply", !u.session, u.session);
  await t.send(reply(0.37, 0.14)); await t.wait(120);
  u = t.usage();
  ok("A4 reply fills Session (37%)", u.session && u.session.percent === 37, u.session);
  ok("A5 weekly still the /usage figure", u.weekly && u.weekly.percent === 12, u.weekly);
  t.state.usageBody = WEEKLY_ONLY(14);
  for (let i = 0; i < 3; i++) await t.poll();
  u = t.usage();
  ok("A6 Session survives the per-minute refresh", u.session && u.session.percent === 37, u.session);
  ok("A7 weekly follows /usage (14%)", u.weekly && u.weekly.percent === 14, u.weekly);
  ok("A8 no error reported", !t.err(), t.err());
  ok("A9 plan looked up once, then remembered", t.state.orgCalls === 1, t.state.orgCalls);

  // --- B. Free, reply arrives BEFORE the first poll ----------------------
  t = boot({ capabilities: ["chat"] }, WEEKLY_ONLY(5));
  await t.wait(40);
  await t.send(reply(0.08, 0.05)); await t.wait(150);
  u = t.usage();
  ok("B1 first reply on a fresh install shows Session", u.session && u.session.percent === 8, u);

  // --- C. Free, /usage has content we can't read a limit from ------------
  t = boot({ capabilities: ["chat"] }, { five_hour: null, seven_day: null, limits: [], pace: { state: "fresh", runs_out_at: null } });
  await t.wait(40); await t.poll();
  ok("C1 unreadable Free /usage is not an error", t.usage().unmetered === true && !t.err(), { u: t.usage(), e: t.err() });
  await t.send(reply(0.5, 0.2)); await t.wait(120);
  u = t.usage();
  ok("C2 reply fills Session and Weekly", u.session && u.session.percent === 50 && u.weekly && u.weekly.percent === 20, u);

  // --- D. Paid plan with no session limit (weekly only) ------------------
  t = boot({ capabilities: ["chat", "claude_max"], rate_limit_tier: "default_claude_max_20x" }, WEEKLY_ONLY(40));
  await t.wait(40); await t.poll();
  u = t.usage();
  ok("D1 paid weekly-only stays paid", u.unmetered === false && u.weekly && u.weekly.percent === 40, u);
  await t.send(reply(0.9, 0.9)); await t.wait(120);
  u = t.usage();
  ok("D2 paid: reply reading is not used", !u.session && u.weekly.percent === 40 && !t.store["sse_usage_by_org"], { u, s: t.store["sse_usage_by_org"] });

  // --- E. Paid plan with a session: untouched, plan never looked up ------
  t = boot({ capabilities: ["chat", "claude_pro"] }, { limits: [{ kind: "session", percent: 22, resets_at: iso(3 * H) }, { kind: "weekly_all", percent: 9, resets_at: iso(90 * H) }] });
  await t.wait(40); await t.poll();
  u = t.usage();
  ok("E1 paid with session: as before", u.unmetered === false && u.session.percent === 22 && u.weekly.percent === 9, u);
  ok("E2 no plan lookup needed", t.state.orgCalls === 0, t.state.orgCalls);

  // --- F. Team org without a session entry -------------------------------
  t = boot({ capabilities: ["chat"], raven_type: "team" }, WEEKLY_ONLY(3));
  await t.wait(40); await t.poll();
  ok("F1 Team org is never treated as Free", t.usage().unmetered === false, t.usage());

  // --- G. Org record that says nothing about the plan --------------------
  t = boot({}, WEEKLY_ONLY(3));
  await t.wait(40); await t.poll();
  ok("G1 unknown plan changes nothing", t.usage().unmetered === false, t.usage());

  console.log(f ? `\nRESULT: FAIL (${f})` : "\nRESULT: PASS - Free partial /usage");
  process.exit(f ? 1 : 0);
})();
