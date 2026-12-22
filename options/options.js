// options.js (v1.6)
// - v1.4.7: Extra usage card — `stripFields.extra` (show/hide the spend
//   segment, E chip and popup card) and `extraAlerts`.
// - v1.3.1: `projectsButton` toggle for the Projects button injected into
//   claude.ai's composer. It writes into Claude's own UI rather than our strip,
//   so it gets an explicit off switch even though it's on by default.
// - v1.2.17: `forecastAlerts` toggle. Separate from the threshold notifications
//   because it answers a different question ("will I run out early?" vs "have I
//   crossed 75%?"), and some people want the milestones without the projection.

// v1.5.5: translations (i18n/i18n.js). Only ever called at render time.
const tx = (k, v) => CUM_I18N.t(k, v);
const txh = (k, v) => CUM_I18N.th(k, v);
const txp = (k, n, v) => CUM_I18N.tp(k, n, v);

const SCOPES = ["session", "weekly"];

let state = {
  sessionThresholds: [],
  weeklyThresholds:  [],
  notificationsEnabled: true,
  // v1.2.17: the one-shot "on pace to hit your session limit in ~N minutes"
  // heads-up. Separate from the threshold notifications because it answers a
  // different question, and some people want the milestones without the
  // projection (or the other way round).
  forecastAlerts: true,
  resetAlerts: true,   // v1.5.7: "your limit has reset" notification
  projectsButton: true,
  chatSearch: true,
  chatTools: true,   // v1.6.6
  chatToolsSavePrompt: true,   // v1.6.6
  extraShow: true,
  toolbarBadge: true,
  tipsEnabled: true,
  extraAlerts: true,
  pollMinutes: 1,
  language: "auto"   // v1.5.5
};

async function load() {
  const { settings } = await chrome.runtime.sendMessage({ type: "get-state" });
  state.sessionThresholds = settings.sessionThresholds || [];
  state.weeklyThresholds  = settings.weeklyThresholds  || [];
  state.notificationsEnabled = settings.notificationsEnabled !== false;
  state.forecastAlerts = settings.forecastAlerts !== false;
  state.resetAlerts = settings.resetAlerts !== false;
  state.projectsButton = settings.projectsButton !== false;
  state.chatSearch = settings.chatSearch !== false;
  state.chatTools = settings.chatTools !== false;
  document.getElementById("chat-tools").checked = state.chatTools;
  state.chatToolsSavePrompt = settings.chatToolsSavePrompt !== false;
  syncChatToolsRows();
  state.extraShow = !(settings.stripFields && settings.stripFields.extra === false);
  state.extraAlerts = settings.extraAlerts !== false;
  state.toolbarBadge = settings.toolbarBadge !== false;
  document.getElementById("toolbar-badge").checked = state.toolbarBadge;
  state.tipsEnabled = settings.tipsEnabled !== false;
  document.getElementById("tips-enabled").checked = state.tipsEnabled;
  state.pollMinutes = settings.pollMinutes || 1;
  document.getElementById("extra-show").checked = state.extraShow;
  document.getElementById("extra-alerts").checked = state.extraAlerts;
  document.getElementById("notifications-enabled").checked = state.notificationsEnabled;
  document.getElementById("forecast-alerts").checked = state.forecastAlerts;
  document.getElementById("reset-alerts").checked = state.resetAlerts;
  document.getElementById("projects-button").checked = state.projectsButton;
  document.getElementById("chat-search").checked = state.chatSearch;
  document.getElementById("poll-minutes").value = state.pollMinutes;
  state.language = settings.language || "auto";
  renderLanguage();
  renderAll();
}

// v1.5.5: language picker. "Automatic" names the language it would pick now;
// the other options show each language in its own name (never translated).
function renderLanguage() {
  const sel = document.getElementById("language");
  if (!sel) return;
  const nameOf = (code) => (CUM_I18N.LANGS.find((l) => l.code === code) || CUM_I18N.LANGS[0]).name;
  sel.textContent = "";
  const auto = document.createElement("option");
  auto.value = "auto";
  auto.textContent = tx("o.lang.auto", { lang: nameOf(CUM_I18N.detected()) });
  sel.appendChild(auto);
  for (const l of CUM_I18N.LANGS) {
    const o = document.createElement("option");
    o.value = l.code;
    o.textContent = l.name;
    sel.appendChild(o);
  }
  sel.value = state.language || "auto";
}

async function saveLanguage() {
  const sel = document.getElementById("language");
  state.language = sel.value || "auto";
  CUM_I18N.setPref(state.language);   // re-translates the page now (onChange)
  try {
    await chrome.runtime.sendMessage({ type: "save-settings", settings: { language: state.language } });
  } catch (_) {}
}

function renderAll() {
  for (const scope of SCOPES) {
    renderChips(`${scope}-grid`, state[`${scope}Thresholds`], scope);
  }
}

function renderChips(containerId, list, scope) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";
  container.setAttribute("data-empty", tx("o.thresholds.empty"));
  for (const value of [...list].sort((a, b) => a - b)) {
    const chip = document.createElement("div");
    chip.className = "chip";
    chip.innerHTML = `<span>${value}%</span>`;
    const btn = document.createElement("button");
    btn.setAttribute("aria-label", tx("o.chip.remove", { value }));
    btn.textContent = "×";
    btn.addEventListener("click", () => {
      const i = list.indexOf(value);
      if (i > -1) list.splice(i, 1);
      renderChips(containerId, list, scope);
    });
    chip.appendChild(btn);
    container.appendChild(chip);
  }
}

function addThreshold(scope) {
  const input = document.getElementById(`${scope}-input`);
  const raw = parseInt(input.value, 10);
  if (isNaN(raw) || raw < 1 || raw > 100) { input.focus(); return; }
  const list = state[`${scope}Thresholds`];
  if (!list.includes(raw)) list.push(raw);
  input.value = "";
  renderChips(`${scope}-grid`, list, scope);
}

async function save() {
  state.notificationsEnabled = document.getElementById("notifications-enabled").checked;
  state.forecastAlerts = document.getElementById("forecast-alerts").checked;
  state.resetAlerts = document.getElementById("reset-alerts").checked;
  state.projectsButton = document.getElementById("projects-button").checked;
  state.chatSearch = document.getElementById("chat-search").checked;
  state.chatTools = document.getElementById("chat-tools").checked;
  // greyed out (and left as it was) while the chat tools are off
  if (state.chatTools && !document.getElementById("chat-tools-save").disabled) {
    state.chatToolsSavePrompt = document.getElementById("chat-tools-save").checked;
  }
  syncChatToolsRows();
  state.extraShow = document.getElementById("extra-show").checked;
  state.extraAlerts = document.getElementById("extra-alerts").checked;
  state.toolbarBadge = document.getElementById("toolbar-badge").checked;
  state.tipsEnabled = document.getElementById("tips-enabled").checked;
  const pm = parseInt(document.getElementById("poll-minutes").value, 10);
  state.pollMinutes = isNaN(pm) ? 1 : Math.max(1, Math.min(60, pm));
  document.getElementById("poll-minutes").value = state.pollMinutes;
  await chrome.runtime.sendMessage({
    type: "save-settings",
    settings: {
      sessionThresholds: state.sessionThresholds,
      weeklyThresholds:  state.weeklyThresholds,
      notificationsEnabled: state.notificationsEnabled,
      forecastAlerts: state.forecastAlerts,
      resetAlerts: state.resetAlerts,
      projectsButton: state.projectsButton,
      chatSearch: state.chatSearch,
      chatTools: state.chatTools,
      chatToolsSavePrompt: state.chatToolsSavePrompt,
      extraAlerts: state.extraAlerts,
      toolbarBadge: state.toolbarBadge,
      tipsEnabled: state.tipsEnabled,
      // Merged into the stored stripFields by background (save-settings), so
      // only this one key changes.
      stripFields: { extra: state.extraShow },
      pollMinutes: state.pollMinutes,
      language: state.language || "auto"
    }
  });
  const msg = document.getElementById("saved-msg");
  msg.classList.add("visible");
  setTimeout(() => msg.classList.remove("visible"), 1600);
}

for (const scope of SCOPES) {
  document.getElementById(`${scope}-add`).addEventListener("click", () => addThreshold(scope));
  document.getElementById(`${scope}-input`).addEventListener("keydown", (e) => {
    if (e.key === "Enter") addThreshold(scope);
  });
}
document.getElementById("save").addEventListener("click", save);
document.getElementById("language").addEventListener("change", saveLanguage);

// v1.5.5: re-translate the static page and the dynamic bits on a language change.
CUM_I18N.onChange(() => {
  CUM_I18N.applyDom(document);
  renderLanguage();
  renderAll();
});

(async () => {
  await CUM_I18N.ready();
  CUM_I18N.applyDom(document);
  load();
})();

// v1.6.6: the Save prompt switch sits under the chat tools switch and is only
// live while that one is on.
function syncChatToolsRows() {
  const box = document.getElementById("chat-tools-save");
  const row = document.getElementById("chat-tools-save-row");
  if (!box) return;
  box.disabled = !state.chatTools;
  box.checked = state.chatTools && state.chatToolsSavePrompt;
  if (row) row.style.opacity = state.chatTools ? "" : "0.5";
}
// Grey the row in and out as the switch above it is flipped (saved with Save, like the rest).
document.getElementById("chat-tools").addEventListener("change", (e) => {
  state.chatTools = e.target.checked;
  syncChatToolsRows();
});
document.getElementById("chat-tools-save").addEventListener("change", (e) => {
  state.chatToolsSavePrompt = e.target.checked;
});
