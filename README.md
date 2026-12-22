# Claude Usage Meter

A Chrome extension (Manifest V3) that tracks your Claude.ai usage with:

- **In-composer strip** — a small pill embedded inside the chat composer (just under the project chip), showing session %, reset time, and messages-left when known.
- **Toolbar popup** — Session (5-hour) + Weekly card auto-labelled with whichever Claude model you're actively using. Clicking the toolbar icon immediately fetches fresh data.
- **Grok Usage Meter on the "Now available" card** (v1.6.5): a third row after ChatGPT and Gemini, linking to selectorshub.com/grok-usage-meter/ (`utm_campaign=grok_usage_meter`). × now records which meters it covered (`meters_promo_closed_ids`): anyone who closed the ChatGPT / Gemini card sees it once more with the Grok row only, and a row whose Install was clicked never returns. Logo: `icons/grok-usage-meter-logo.svg` (gradient ids prefixed `cutgrok-`, because it is injected inline).
- **Chat tools, with no limits** (v1.6.6): saved prompts, pinned replies, saved chat links and chat export (Markdown, PDF print view, plain text, copy), brought over from AI Usage Meter 1.2.0 for claude.ai only. `chat-tools/chat-tools.js` is GENERATED from AI Usage Meter's `tools/tools.js` by `tests/port_tools.py` (plans, limits and the other three sites removed; Claude Usage Meter's name, logo, coral and `chat_tools_*` storage keys); to pick up a newer tools.js, re-run it. The print view is `chat-tools/export.html`, opened by the background (`chat-tools-export`). On/off: `settings.chatTools` (gear menu "Chat tools button (right edge)", settings page "Chat tools") switches the whole feature; `settings.chatToolsSavePrompt` ("Save prompt button (chat box)") hides just the Save-as-prompt button on the chat box and is greyed out while the chat tools are off. The panel's wording is English only, as in AI Usage Meter; the switch, settings text and What's new lines are in all 13 languages. What's new 1.6.6 announces it and "Try it" opens the panel. Chrome keeps an extension's storage to 10 MB; a save the browser refuses says so instead of looking saved. Test: `python3 tests/chat-tools.py ..` (from `tests/`).
- **Projects menu keeps up with new projects** (v1.6.6): the menu asks for a fresh list each time it opens (showing what it has meanwhile). The list is requested the way claude.ai's own Project picker requests it, `projects?include_harmony_projects=true&limit=200` (read off the live site, Dec 2026; plain `/projects` is the fallback), with `projects_v2` paging (`{data, pagination:{has_more}}`) for accounts at 200 or more. The project the page is on is reported to the background (`project-seen` -> `projects_seen`), looked up by itself if the list lacks it, and forgotten if it is gone or archived. **Personal projects** (claude.ai's newer kind, links `/code/project/chan_<id>`) are NOT in the projects API under any parameters, so the content script learns them from the page: every link to one that claude.ai shows (the Projects page, the sidebar) and the one the page is on (`harvestPersonalProjects` -> `personal_projects`). They are listed with the rest and open at `/code/project/<id>`; the x on such a row removes it (nothing reports a deletion). A Personal project the page has never shown is not known until then; one visit to claude.ai/projects brings them all in. If the request that lists Personal projects is ever identified, replace the page-learning with it. Tests: `node tests/v166-projects.test.js .` and `python3 tests/personal-projects.py ..` (from `tests/`).
- **More tools: the three sibling meters in, two tools out** (v1.6.5): ChatGPT, Gemini and Grok Usage Meter lead the logo menu (with icons `icons/tools/*-usage-meter.png`), the popup's "More tools by SelectorsHub" drawer and the sidebar row's rotation. Testing Daily and Bookmarks Finder are removed from all three (their icons too). One description, "{name} limits & reset times", in all 13 languages (`c.tool.*-usage-meter.desc`, `p.tools.*UsageMeter`).
- **Free accounts: Session is back** (v1.6.4): Claude now answers `/usage` for some Free accounts with the weekly limit only, never the session. 1.6.3 took any readable `/usage` to mean a paid plan, so it discarded the reading taken from Claude's replies and Session stayed empty. The plan is now read from the account's organization record (only when `/usage` leaves the session out), and on Free the two sources are merged: `/usage` wins where it has a figure, the reply fills the rest. Until the first reply of a window, Session says "shows after your next message". A Free `/usage` in an unreadable shape no longer reports "unrecognised format". Paid plans are read exactly as before. Test: `node tests/v164-free-partial.test.js .`
- **What's new card with Support** (v1.6.3): after updating (never on a fresh install), users see the What's New card once, at the ⚙ gear: search inside a project, projects with history, reset alerts. **Try it** pulses the Projects button. Anyone who hasn't supported also gets a one-line founder note and a **☕ Support** button; its Stripe link carries `utm_medium=whatsnew-card&utm_content=whatsnew`. Showing that ask restarts the Support card's 30-day clock, so nobody is asked twice in a week. The card never appears on the same day as another card, and the "Tips & requests" switch turns it off like the others.
- **Free plan: lockout and reply reading** (v1.6.2): when a Free account runs out of messages, Session now stays at 100% with its reset time (it used to fall back to "waiting…" within a minute, next to "0 left"), and "0 left" clears once the reset passes. The reader for usage inside Claude's replies, the only usage source on Free, also accepts renamed window keys (`five_hour`/`seven_day`), an array form and numeric strings. If a reply carries limit data it still can't read, the claude.ai tab's console prints one line starting `[Claude Usage Meter] limit data in an unread format`, with the data's shape and no values, for the user to send in.
- **Projects button carries the meter's mark** (v1.6.1): a small gauge badge on the folder icon, so beside claude.ai's own "Project" picker it's clear which one is ours. Tooltip: "Open a project with its chat history"; the menu repeats it in one line under the search box.
- **Recent chats for claude.ai's own project picker** (v1.6.1): on the new-chat screen, picking a project with claude.ai's "Project" picker only adds a chip and shows no history. The meter now lists that project's 5 latest chats under the chat box, with **View all in project →**. It follows the chip: switch project and the list switches, clear it and the list goes. Same switch as the Projects button.
- **Projects button on the new chat screen** (v1.6.1): in claude.ai's new layout the + sits inside the chat box, in a slot only as wide as the + itself, so a button placed beside it was squeezed out of view. When the model picker is in its own row under the box, the button now sits just before the model picker instead. Where + and model share one row (older layout), nothing changes.
- **Search inside a project** (v1.6.0): in a project chat, a magnifier appears right before the project name in the header. It lists that project's chats, newest first (the open one in coral), and filters them by title as you type; arrow keys and Enter work, Esc closes. It reads the project's own chat list, falling back to your full chat list filtered by project. Same switch as the sidebar search (**Chat search** in the gear menu).
- **Strip no longer overlaps "Claude is AI and can make mistakes."** (v1.6.0): in a narrow window claude.ai pins that line just above the chat box. The strip now spots text pinned just above the chat box and moves up just enough to clear it; chat messages scrolling underneath are ignored, so it stays still while you scroll. Where claude.ai centres the same line in the row under the chat box, the **Projects** button packs left beside the + / mic controls, then drops to an icon, and in a very narrow window hides rather than print over it.
- **Works with claude.ai's new layout** (v1.5.8): claude.ai is testing a layout that keeps the old page mounted, hidden, underneath the new one. The strip, Projects button, chat search, model detection and theme now attach to the visible page only, so the meter shows again on accounts in that test.
- **Free-plan readings on more accounts** (v1.5.9): the reply request is now recognised on any claude.ai host and path ending in `/completion`, and when fetch is given a URL object rather than a string. With `localStorage.cum_debug = "1"`, a request that looks like a reply but is not recognised is logged as `NOT matched as completion`.
- **"Your limit has reset" alert** (v1.5.7): one desktop notification when a Session or Weekly limit you had used to 80% or more resets, so you know Claude is usable again without checking. Not sent for lightly used windows, never repeated, and skipped when the reset is found more than 12 hours late. Switch: **Settings → Polling & notifications → "Tell me when a limit I nearly used up has reset"** (`resetAlerts`, default on); it also obeys the main "Desktop notifications" switch. State is kept per account (`org:<orgId>:reset_watch`).
- **Extra usage reads the newer `spend` format** (v1.5.7): `/usage` can report extra usage as `spend: { enabled, used: { amount_minor }, limit: { amount_minor } }` (or `cap.money.amount_minor`). It is read first, with `extra_usage` as the fallback, so the Extra segment keeps working if the old field goes away.
- **13 languages** (v1.5.5): English, Chinese (Simplified), Chinese (Traditional), French, German, Hindi, Indonesian, Italian, Japanese, Korean, Portuguese (Brazil), Spanish (Latin America) and Spanish (Spain). By default the extension follows Claude's own interface language (claude.ai's `<html lang>`, remembered as `claude_ui_lang` for the popup, options page and notifications), then the browser language, then English; Settings → Language overrides it (`settings.language`). Strings live in `i18n/strings/<lang>.js`, the runtime in `i18n/i18n.js`; store summaries in `_locales/`. The chat-search box no longer depends on Claude's sidebar heading being in English.
- **Second account in incognito / private windows** (v1.5.4): an incognito window signed in to a different Claude account now shows that account's limits, not the normal window's. Usage is stored per account; see "Several accounts" below. Based on a community PR.
- **No Share prompts** (v1.5.3): the Share button that appeared in the strip after rating, and the Share card, are gone. Sharing lives in the gear menu ("Share my usage card") and the toolbar popup.
- **Free-plan first-message hint** (v1.5.2): Free accounts only get usage from Claude's replies, so before the first message a small card at the Usage segment says "Send your first message". Shown once (`free_hint_done`); the popup's Free-plan text now says the same instead of "Claude no longer shares usage data". Weekly stays hidden on Free until a reply reports it.
- **Fewer pop-up cards** (v1.5.2): at most one card a week; the rating card is asked at most twice (first after 7 days, then 14 days later), share/tools once, donate twice (30 days apart). New "Tips & requests" switch in the gear menu, popup and Settings (`tipsEnabled`), and a "Don't show these cards" link on every card.
- **"Now available" card** (v1.5.1) — a small card on the right of claude.ai pointing to ChatGPT Usage Meter and Gemini Usage Meter (logo + Install each). Existing users see it after the update; new installs only after 2 days. × hides it for good; clicking Install hides that row. Key: `meters_promo_closed` / `meters_promo_clicked` in storage.local.
- **Session % on the toolbar icon** (v1.5.0) — the extension icon shows your current session usage ("34", "MAX" at 100%), coloured green/amber/orange/red. Turn off with "Session % on the icon" in the gear menu, popup or Settings.
- **Usage bars** (v1.4.8, optional) — a thin 2px line under each meter's label that fills with usage; takes no extra room in the strip. On by default; turn off "Usage bars" in the gear menu or popup to hide it.
- **Extra usage** (v1.4.7) — for accounts with extra usage / overage credits switched on (Team, Enterprise, Max), an "Extra $12.40 / $50" segment in the strip, an "E" chip in the collapsed view, and a card in the popup showing spend against the monthly limit. Hidden on accounts without it.
- **Threshold notifications** — desktop alerts (switch them off any time with "Desktop notifications" in the strip's gear menu, the popup, or Settings) when usage crosses percentages you configure (extra usage alerts use the weekly thresholds, when a monthly limit is set).
- **Auto-scroll** — optionally keeps the chat pinned to the bottom while Claude is replying, so the latest text stays in view. Only engages when you're already near the bottom, so scrolling up to read history is never interrupted. Toggle it in **Settings → Reading experience** (on by default).

## Several accounts: normal window + incognito / private / containers (v1.5.4)

State is stored **per Claude account**, in the single `chrome.storage.local`, under the account's org id (`org:<orgId>:usage_state`, `…:usage_history`, `…:last_fired_thresholds`, `…:session_lock`, `…:forecast_notified`, `…:reset_watch`, `…:usage_raw`). It does not matter which window you are in: the same account seen from a normal window and from an incognito window reads and updates the same entry, and two different accounts never share one. Hopping A -> B -> A therefore keeps A's history, fired notification thresholds and lockout. Which account a window is on is read from its `lastActiveOrg` cookie, in that window's own cookie store. Pre-1.5.4 data is migrated under its org the first time that org is seen.

Window-level facts (last error, org-discovery cache, current model) are kept per window; settings, the notify-error flag and the Free-plan SSE snapshots (already keyed by org) are shared.

The background worker can only send the normal window's cookies, so for any other window the `/api/...` requests are performed by a claude.ai tab living in that window (`proxy-fetch` message handled in `content-script.js`). A private window therefore needs at least one open claude.ai tab to be polled, and the extension has to be allowed in private windows (Chrome: *Allow in Incognito*; Firefox: *Run in Private Windows*). No `"incognito": "split"` is used, so it works the same in Chrome, Edge and Firefox. Toolbar badge: normal window = global badge, other windows = tab-specific badges.

## Install

1. Unzip the folder.
2. Open `chrome://extensions` (or `edge://`, `brave://`, etc.).
3. Toggle **Developer mode** on.
4. Click **Load unpacked** → select the `claude-usage-meter` folder.
5. **Sign in to claude.ai in the same browser profile.**
6. Open a claude.ai chat — the usage strip appears inside the composer area.

**If upgrading from an earlier version, remove the old install first** at `chrome://extensions`.

## How it works

**Polling.** The service worker calls `GET https://claude.ai/api/organizations/{id}/usage` every N minutes (default 1, configurable). The endpoint returns a snapshot like:

```json
{
  "five_hour":      { "utilization": 34, "resets_at": "..." },
  "seven_day":      { "utilization": 72, "resets_at": "..." },
  "seven_day_opus": { "utilization": 93, "resets_at": "..." },
  "extra_usage":    { "is_enabled": true, "monthly_limit": 5000, "used_credits": 1240, "utilization": 24.8 }
}
```

Extra usage may instead (or also) arrive as `"spend": { "enabled": true, "used": { "amount_minor": 1240 }, "limit": { "amount_minor": 5000 } }`; when it does, that is what is shown.

Cookies are sent automatically because `manifest.json` declares `host_permissions` for `claude.ai`.

**Model detection.** A content script scans the page DOM for the model selector button (text matching `Claude (Opus|Sonnet|Haiku) [version]`) and reports the active family to the service worker. The popup's Weekly card uses that family to pick the matching scope:

- Opus user → `seven_day_opus`, with `seven_day` as fallback
- Sonnet/Haiku user → `seven_day_sonnet`/`seven_day_haiku` if present, else `seven_day`
- Unknown / no claude.ai tab open → just `seven_day`, labelled "Weekly"

**Messages-left.** Comes from intercepting the `message_limit` event embedded in Claude's chat completion SSE stream. Only populates after you send a message under the installed extension.

**Click toolbar icon = fresh fetch.** The popup fires a force-refresh on open with a pulsing loading indicator, then renders.

## In-composer strip

The content script finds the contenteditable input, walks up to the composer wrapper (`<fieldset>` typically), and inserts the strip as the wrapper's first child. A MutationObserver keeps it remounted across React rerenders and chat navigations. Click × to hide for 12 hours.

## SelectorsHub discovery (v1.3.7)

- **Byline** — "by SelectorsHub" next to the strip logo in the expanded view. First thing shed when space is tight; hidden when collapsed.
- **Logo menu** — hovering the logo says "offered by SelectorsHub · Click to try more free tools from us". Clicking opens a menu of 12 tools with their icons (Screenshot with URL, TestCase Studio, Check My Links, Page Load Timer, SelectorsHub, CSSViewer, ClearCache, Auto Data Filler, Modify Header, AnyFormat, Bookmarks Finder, Testing Daily; icons in icons/tools/) plus "See all 15+ free tools" and "About this meter". Closes on outside click, Esc or a pick. Ctrl/Cmd/middle click on the logo still opens the product page.
- **Limit-reached line** — when Session or Weekly hits 100%, the strip shows "Meanwhile, try <tool> →" (short form "Try <tool> →" when tight; hidden ≤640px and when collapsed). × or a click hides it until the next reset, across tabs. `TEST_BUILD = true` shows it at any usage and rolls the tool every 45s.
- UTM mediums: `logo-menu`, `logo-menu-all`, `logo-menu-about`, `limit-reached`.

## Chat tokens (v1.3.6)

The strip shows the size of the chat you're in — **Chat ~36.9K tokens** — after the meters. Claude re-reads the whole active branch of a chat with every reply, so this is roughly what each new message there costs against your limits, and the one usage number you can act on: start a new chat.

It's measured in `background.js` (`loadChatTokens()`) from `GET /api/organizations/{id}/chat_conversations/{uuid}?tree=True&rendering_mode=messages&render_all_tools=true`, **once when a chat opens and once after each reply finishes** (the injector posts `completion_done` when a stream closes; the content script waits 1.5s for the message to be persisted). Never on a timer. Cached per chat for 20 seconds and dropped on any account or org switch.

Only the **active branch** is counted — `tree=True` returns every edit and retry, so the code walks `parent_message_uuid` back from `current_leaf_message_uuid`. Counted: text from both sides, tool inputs and tool results (web search results and artifacts live there), attachment text, and images/PDFs at a flat estimate (≤1,600 per image, 1,500 per PDF page). Thinking blocks are skipped, since prior-turn thinking is stripped from context. Project knowledge and the system prompt aren't visible in that response and aren't included — the tooltip says so.

The count is an **estimate** (hence `~`): Claude's tokenizer isn't public, so `estimateTokens()` counts word and symbol pieces, which tracks it far better than chars/4 on code and non-Latin scripts. The number is neutral, turning amber at 100K and orange at 150K. The tooltip carries the breakdown (You · Claude · Files).

**Collapsed and narrow.** The chat size is never dropped for width. The collapsed pill has a matching chip after the meter rings — a speech-bubble glyph and the number, same colours, same tooltip. In the expanded strip the "tokens" word goes first (fit level 1, or below 640px), then the segment switches to that same compact form, glyph instead of the "Chat" label (fit level 4, or below 480px). If the fully shed expanded strip *still* doesn't fit, it **auto-collapses**: `fitStrip()` shows the collapsed pill (all numbers, chat size included) for as long as the width stays short, and returns to the expanded view when room comes back. That is a layout state, not a preference — the stored collapse setting is untouched and the expand button hides meanwhile. Horizontal scroll remains the last resort after that. Toggle: **Chat tokens** in the strip's gear and the popup panel.

Not included on purpose: a "cost in credits" figure (claude.ai publishes no such unit, so any number would be invented) and a prompt-cache countdown (the cache lifetime isn't published for claude.ai either).

## Projects button (v1.3.1)

A **Projects** button sits in the composer footer, right after the Chat / Cowork control, and drops the account's project list: type to filter, arrow keys to move, Enter to open, and the projects you open most pinned to the top under **Recent** (recorded locally, in `chrome.storage.local`). Selecting one navigates to `/project/{uuid}`; Cmd/Ctrl-click opens it in a new tab.

The menu's last line names the extension and links straight to the toggle, since a button that appears inside Claude's own composer would otherwise look like Anthropic's. The toggle itself is in all three settings surfaces: the gear on the strip, the popup's **Show in strip** panel, and the settings page.

The list comes from `GET /api/organizations/{id}/projects` in the service worker — the org id lives in the HttpOnly `lastActiveOrg` cookie, which a content script can't read — cached for a minute and dropped on any account or org switch. The button is anchored to `[data-surface-segment]`, a data attribute the app owns, rather than to generated class names. Turn it off under **Chat box** on the settings page.

## Chat history search (v1.3.4, simplified in v1.3.5)

A search box sits in Claude's sidebar directly above the **Chats and tasks** heading. The account's whole conversation list is fetched once from `GET /api/organizations/{id}/chat_conversations` in the service worker (paginated, cached for 45 seconds) and filtered locally on every keystroke, so typing is instant. Ranking is three-tier — a title that *starts* with the term beats one that merely contains it, which beats a hit in the auto-summary — with most-recent first inside each tier. Matches are highlighted.

The panel is deliberately bare: matching chats, and one line naming the extension with a link to its off switch. It **only opens once something is typed** — a dropdown that appears on a bare click just to report its own loading makes the box feel slower than it is, so focus quietly warms the list instead and the first keystroke is instant. Emptying the field dismisses it again. The chat count lives in the placeholder (`Search 607 chats`) rather than in the panel: it is a standing fact about the box, not a result, the placeholder is already showing at exactly the moment the number is worth knowing, and it never appears as something that had to load. The only non-result the panel shows is a single short line when a query matches nothing.

**v1.3.5 removed the message-text search.** It read the 150 most recent chats one by one on demand, with progress and a Stop. The button that drove it was the only way in, so removing it took the whole path: the scan driver, its state, the snippet rendering and the related styles are gone from the content script. `scanConversations()` and its message route survive in `background.js`, annotated as unreachable — they are written and tested, and re-wiring means adding a caller. If message search isn't coming back, delete them rather than leave them to rot.

The box leads with the meter's gauge mark, then a hairline, then the magnifier — the mark keeps its colour while the magnifier stays a muted utility glyph, so the pair reads as "brand, then function". A click anywhere in the box lands in the field.

The artwork lives in `icons/usage-meter-logo.svg`, and is read by a **content-script `fetch`** of its extension URL, then parsed and injected. It is deliberately not an `<img src>` or a CSS `background-image`: both are page resource loads, and claude.ai's CSP does not list `chrome-extension:` in `img-src`, so the icon renders blank either way. This is the only place in the extension that loads an image resource at all — every other icon is inline markup, which is why nothing else ever hit this. If the fetch fails, the mark falls back to `meterLogoSvg()`, the same builder the strip uses.

Anchoring matches the heading by its **visible text**, not by class names, which are generated and change between deploys; the most specific label is tried first so a nav link reading "Chats" can't steal the anchor from "Chats and tasks". Being the heading's previous sibling is not the same as being *above* it — if the label shares a flex row with a chevron, a sibling lands beside it and squeezes the text — so the code climbs to the nearest parent that genuinely stacks its children (block, column flex, or a single-track grid), climbing past row-flex and `display:contents` wrappers. If no heading is found — collapsed rail, logged out, a redesign — nothing mounts, rather than guessing at a container and landing in the middle of the chat list. The results panel is portaled to `<body>` because the sidebar scrolls and clips its own subtree. Both conversation caches are dropped on any account or org switch. Turn it off under **Sidebar** on the settings page.

## Sidebar promo slot (v1.3.2)

Claude's sidebar gets **at most one** row from this extension, ever. The desktop-app row holds the slot first; once it's dismissed, a **More tools by SelectorsHub** row takes its place; once that's dismissed too, the sidebar is left alone permanently. Both dismissals are stored in `chrome.storage.local` and sync across open tabs via `storage.onChanged`.

As of v1.3.4 the **first** row rotates too. It used to say one thing forever ("Desktop version available"), which left the Firefox build with nowhere to be announced — and a second row for it would have broken the one-row rule that keeps this from reading as adware. So the row keeps its identity and rotates its second line through Claude Usage Meter news: *Now available for Firefox* (linking to the product page) and *Desktop version available* (linking to the latest release). Firefox leads, because the news anchor key is new and so every existing install starts that rotation at index 0 on update.

The tools row keeps a fixed identity — same position, same title, same icon — and rotates only its second line through a small set of broad-appeal tools, one every three days. Rotating the whole button would make it behave like an ad carousel; naming a specific tool converts far better than a generic "All tools" link. The index is derived from a stored anchor timestamp rather than a stored index, so every open tab computes the same tool with no coordination and no write per rotation, and the row is re-pointed in place rather than rebuilt so it never flashes on a MutationObserver pass.

Styling is shared between both rows via `.cut-promo-row` in `overlay.css`.

## More tools drawer (popup)

The full SelectorsHub catalogue lives in the popup rather than in claude.ai's UI — opening the popup is an intent signal, so the drawer costs nothing in attention and asks nothing of anyone who ignores it. It starts collapsed, builds its cards on first open only, and remembers whether it was left open.

Every outbound link in both surfaces carries `utm_source=claude-usage-meter` with `utm_medium=sidebar` or `popup`, so the two can be compared.

## Files

```
claude-usage-meter/
├── manifest.json           MV3 manifest
├── background.js           Service worker — polling, scope selection, notifications
├── content-script.js       Isolated-world: composer-mounted strip + model detection
├── page-injector.js        Main-world: tees SSE bodies for message_limit
├── overlay.css             Composer-strip styles (adapts to light/dark)
├── popup/                  Toolbar popup UI
├── options/                Settings page
└── icons/
```

## Troubleshooting

| Symptom | Try |
|---|---|
| Popup empty | Wait ~3s after opening — fresh fetch runs on open. If still empty, error banner will explain why. |
| "Not signed in to claude.ai" | Sign in in the same browser profile. |
| Strip not appearing in chat | Reload the claude.ai tab. If you hit × earlier, popup → **Reset** clears the dismiss. |
| "Weekly" label not showing model name | The content script may not have detected the picker yet — wait a few seconds, or open the model dropdown once. |
| Messages-left never shows | Send a fresh message; it populates from the response SSE stream. |
| Live diagnostics | `chrome://extensions` → service worker → Console. |

## Caveats

- `/usage`, `chat_conversations`, and the SSE `message_limit` shape are undocumented and can change. If the conversation endpoints move, title search goes quiet and the message scan finds nothing.
- `chrome.alarms` minimum period is 1 minute.
- Tracks claude.ai web usage, not API key usage.

## Permissions

- `storage`, `alarms`, `notifications`, `tabs` — local state, polling, alerts, broadcasting to claude.ai tabs.
- `host_permissions: claude.ai` — to call the usage and conversation endpoints and inject the strip, sidebar row, and search box.

Nothing leaves your browser.
