// chat-tools/export.js - print view for a chat exported by the chat tools (chat-tools/chat-tools.js).
// Brought over from AI Usage Meter (v1.2.0).
// The chat arrives as a list of messages (each one Markdown), stored for a
// moment by the background under "chat_tools_export:<id>" (the id is in this page's
// address). It is turned into page
// elements here with createElement / textContent only, so nothing in a chat
// can run as code.
(function () {
  "use strict";
  const doc = document.getElementById("doc");
  const key = "chat_tools_export:" + (location.hash || "").slice(1);
  let data = null;

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  // ---- inline Markdown: `code`, **bold**, *italic*, ~~strike~~, [text](url)
  function inline(parent, text) {
    const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|(\[[^\]\n]+\]\((https?:\/\/[^\s)]+)\))|(\*[^*\s][^*\n]*\*)/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      const s = m[0];
      if (m[1]) parent.appendChild(el("code", "", s.slice(1, -1)));
      else if (m[2]) { const b = el("strong"); inline(b, s.slice(2, -2)); parent.appendChild(b); }
      else if (m[3]) parent.appendChild(el("del", "", s.slice(2, -2)));
      else if (m[4]) { const a = el("a", "", s.slice(1, s.indexOf("](")));
        a.href = m[5]; a.rel = "noopener noreferrer"; a.target = "_blank"; parent.appendChild(a); }
      else { const i = el("em"); inline(i, s.slice(1, -1)); parent.appendChild(i); }
      last = m.index + s.length;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  // ---- block Markdown
  function render(md, into) {
    const lines = md.replace(/\r\n?/g, "\n").split("\n");
    let i = 0, para = [];
    const flush = () => { if (para.length) { const p = el("p"); para.forEach((l, k) => { if (k) p.appendChild(el("br")); inline(p, l); }); into.appendChild(p); para = []; } };
    const cells = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
    while (i < lines.length) {
      const line = lines[i];
      const fence = line.match(/^\s*(```+|~~~+)\s*([\w+#.-]*)\s*$/);
      if (fence) {
        flush();
        const body = []; i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++]);
        i++;
        const pre = el("pre"); pre.appendChild(el("code", "", body.join("\n"))); into.appendChild(pre);
        continue;
      }
      if (!line.trim()) { flush(); i++; continue; }
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) { flush(); const n = el("h" + Math.min(6, h[1].length + 1)); inline(n, h[2]); into.appendChild(n); i++; continue; }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flush(); into.appendChild(el("hr")); i++; continue; }
      if (/^\s*>/.test(line)) {
        flush();
        const q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ""));
        const bq = el("blockquote"); render(q.join("\n"), bq); into.appendChild(bq);
        continue;
      }
      if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        flush();
        const table = el("table"), thead = el("thead"), tbody = el("tbody"), hr = el("tr");
        cells(line).forEach((c) => { const th = el("th"); inline(th, c); hr.appendChild(th); });
        thead.appendChild(hr); table.appendChild(thead); i += 2;
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
          const tr = el("tr"); cells(lines[i++]).forEach((c) => { const td = el("td"); inline(td, c); tr.appendChild(td); }); tbody.appendChild(tr);
        }
        table.appendChild(tbody); into.appendChild(table);
        continue;
      }
      const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
      if (item.test(line)) {
        flush();
        const stack = [];   // { indent, list }
        while (i < lines.length) {
          const m = lines[i].match(item);
          if (!m) {
            if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && stack.length) {      // continuation of the item above
              const li = stack[stack.length - 1].list.lastElementChild;
              if (li) { li.appendChild(document.createTextNode(" ")); inline(li, lines[i].trim()); }
              i++; continue;
            }
            break;
          }
          const indent = m[1].replace(/\t/g, "  ").length, ordered = /\d/.test(m[2]);
          while (stack.length && indent < stack[stack.length - 1].indent) stack.pop();
          if (!stack.length || indent > stack[stack.length - 1].indent) {
            const list = el(ordered ? "ol" : "ul");
            if (stack.length) (stack[stack.length - 1].list.lastElementChild || stack[stack.length - 1].list).appendChild(list);
            else into.appendChild(list);
            stack.push({ indent, list });
          }
          const li = el("li"); inline(li, m[3]); stack[stack.length - 1].list.appendChild(li);
          i++;
        }
        continue;
      }
      para.push(line.replace(/\s{2,}$/, ""));
      i++;
    }
    flush();
  }

  function show(d) {
    data = d;
    document.title = d.title + " · chat export";
    doc.textContent = "";
    doc.appendChild(el("h1", "", d.title));
    doc.appendChild(el("p", "meta", d.site + " chat · exported " + new Date(d.at).toLocaleString() + " · " + d.url));
    for (const m of d.messages || []) {
      doc.appendChild(el("h2", "who" + (m.role === "user" ? " you" : ""), m.role === "user" ? "You" : d.site));
      const box = el("section");
      render(m.md, box);
      doc.appendChild(box);
    }
  }

  document.getElementById("print").addEventListener("click", () => window.print());
  document.getElementById("md").addEventListener("click", () => {
    if (!data) return;
    const name = (data.title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "chat") + ".md";
    const url = URL.createObjectURL(new Blob([data.markdown], { type: "text/markdown;charset=utf-8" }));
    const a = el("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
  });

  // callback form: works the same in Chrome and Firefox without the compatibility file
  chrome.storage.local.get(key, (r) => {
    void chrome.runtime.lastError;
    const d = r && r[key];
    if (!d || !d.markdown) { doc.textContent = ""; doc.appendChild(el("p", "fail", "This export is no longer available. Go back to the chat and export it again.")); return; }
    show(d);
    chrome.storage.local.remove(key);      // it only needed to travel here
  });
})();
