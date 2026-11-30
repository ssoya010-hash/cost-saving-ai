// Renders window.GUIDE. The overview is always the page; every detail (step, FAQ, troubleshooting,
// glossary, reference) opens in a modal. Routes stay in the hash (#vault, #faq …) so links can be shared;
// closing the modal or pressing Back returns to the overview.
(function () {
  const G = window.GUIDE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // inline: `code`, **bold**, [text](url), [TBD …] / [TODO …]
  const md = s => esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\[(TBD|TODO)([^\]]*)\]/g, '<span class="tbd-inline">TBD$2</span>');
  const stepById = id => G.steps.find(s => s.id === id);
  const isTbd = b => b.type === "tbd" || b.type === "todo";
  const countTbd = blocks => blocks.reduce((n, b) => n + (isTbd(b) ? 1 : 0) + (b.blocks ? countTbd(b.blocks) : 0), 0);
  const copyBtn = (label = "Copy") => `<button type="button" class="copy" aria-label="Copy to clipboard">${label}</button>`;

  // ---------- blocks ----------
  function table(head, rows) {
    return `<div class="tbl"><table><thead><tr>${head.map(h => `<th>${md(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${md(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  const code = (lang, text) =>
    `<div class="code"><div class="code-bar"><span>${esc(lang)}</span>${copyBtn()}</div><pre><code data-copy>${esc(text)}</code></pre></div>`;
  const oneLine = (cls, label, text) =>
    `<div class="${cls}"><span class="lbl">${esc(label)}</span><code data-copy>${esc(text)}</code>${copyBtn()}</div>`;

  function kafkaTree() {
    const K = G.kafka;
    return `<div class="tree" role="group" aria-label="Kafka topic decision">
      <div class="tree-q">❓ ${md(K.q1)}</div>
      <div class="tree-row">
        <div class="tree-col"><span class="tag yes">Yes</span><div class="tree-card ok">${md(K.yes)}</div></div>
        <div class="tree-col"><span class="tag no">No</span>
          <div class="tree-q small">❓ ${md(K.q2)}</div>
          <div class="tree-row">${K.branches.map(b => `<div class="tree-card">
              <h4>${esc(b.name)}</h4><p><b>Repo:</b> ${md(b.repo)}</p><p><b>How to tell:</b> ${md(b.how)}</p>
              <ol>${b.steps.map(x => `<li>${md(x)}</li>`).join("")}</ol></div>`).join("")}</div>
          <p class="muted">${md(K.unsure)}</p></div>
      </div></div>`;
  }
  function pipeline() {
    const n = [["config detect", "repo → config"], ["plan", "9 MCP queries"], ["Gate 1", "you approve"], ["collect", "Mimir + Loki"],
      ["score", "P0/P1/P2"], ["report", "daily · summary · full"], ["Gate 2", "you approve"]];
    return `<ol class="pipe" aria-label="Report pipeline">${n.map(([a, b]) =>
      `<li class="${a.startsWith("Gate") ? "gate" : ""}"><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join("")}</ol>`;
  }
  const verdicts = () => `<div class="verdicts">
      <div class="v go"><b>GO</b><span>P0 = 0 and every criterion passes</span></div>
      <div class="v cond"><b>CONDITIONAL GO</b><span>P0 = 0 and P1 ≥ 1</span></div>
      <div class="v nogo"><b>NO-GO</b><span>P0 ≥ 1</span></div></div>`;

  function block(b) {
    switch (b.type) {
      case "h": return `<h3>${md(b.text)}</h3>`;
      case "p": return `<p>${md(b.text)}</p>`;
      case "note": return `<div class="note">ℹ️ ${md(b.text)}</div>`;
      case "callout": return `<div class="callout">🔐 ${md(b.text)}</div>`;
      case "tbd": case "todo": return `<div class="tbd">🚧 <b>TBD</b> ${md(b.text)}</div>`;
      case "table": return table(b.head, b.rows);
      case "code": return code(b.lang, b.text);
      case "cmd": return oneLine("cmd", b.label || "Command", b.text);
      case "prompt": return oneLine("prompt", b.label || "Ask Devin", b.text);
      case "flow": return `<ol class="flow">${b.items.map(([a, c]) => `<li><b>${md(a)}</b><span>${md(c)}</span></li>`).join("")}</ol>`;
      case "details": return `<details class="more"><summary>${md(b.summary)}</summary>${b.blocks.map(block).join("")}</details>`;
      case "kafka": return kafkaTree();
      case "pipeline": return pipeline();
      case "verdicts": return verdicts();
      default: return "";
    }
  }
  function gallery(shots) {
    if (!shots || !shots.length) return "";
    return `<h3>Screenshots</h3><div class="gallery">${shots.map(s => `
      <figure class="shot" data-src="assets/screenshots/${esc(s.src)}">
        <button type="button" class="shot-btn" aria-label="Enlarge: ${esc(s.caption)}">
          <img src="assets/screenshots/${esc(s.src)}" alt="${esc(s.caption)}" loading="lazy">
          <span class="ph">📷 Screenshot needed<br><code>${esc(s.src)}</code></span>
        </button><figcaption>${md(s.caption)}</figcaption></figure>`).join("")}</div>`;
  }

  // ---------- overview (always the page) ----------
  function flowStrip() {
    const lanes = { pre: "⓪ Pre-work", capture: "① Capture", measure: "② Measure", decide: "③ Decide" };
    return `<section class="flowstrip" aria-label="How it works"><p class="eyebrow">How it works</p>
      <ol>${G.flow.map((f, i) => `<li class="lane-${f.lane}">
        <span class="ln">${i === 0 || G.flow[i - 1].lane !== f.lane ? esc(lanes[f.lane]) : "&nbsp;"}</span>
        <b>${esc(f.who)}</b><span>${md(f.what)}</span></li>`).join("")}</ol></section>`;
  }
  function stepCard(s) {
    const t = countTbd(s.blocks);
    return `<a class="card" href="#${s.id}" data-open>
      <div class="card-top"><span class="n">${s.n}</span><span class="meta">⏱ ${esc(s.time)}</span></div>
      <h3>${esc(s.title)}</h3><p>${md(s.summary)}</p>
      <div class="card-foot"><span class="who">👤 ${esc(s.owner)}</span>
      ${t ? `<span class="badge tbd-b">${t} TBD</span>` : '<span class="badge ok-b">ready</span>'}</div></a>`;
  }
  function overview() {
    return `
    <section class="hero">
      <p class="eyebrow">Self-serve guide · updated ${esc(G.updated)}</p>
      <h1>${esc(G.title)}</h1>
      <p class="lede">${md(G.tagline)}</p>
    </section>
    ${flowStrip()}
    <section class="point" aria-labelledby="point-h">
      <div class="bg-pair" aria-hidden="true">
        <div class="db blue"><b>Blue</b><span>current version<br>e.g. Aurora 3.04</span><i>12 ms</i></div>
        <div class="vs">same query<br>replayed →</div>
        <div class="db green"><b>Green</b><span>target version<br>e.g. Aurora 3.07</span><i>58 ms ▲</i></div>
        <p class="bg-cap">Illustrative: one query, slower on Green → flagged as P0</p>
      </div>
      <div class="point-text">
        <h2 id="point-h">${esc(G.point.title)}</h2>
        <p>${md(G.point.text)}</p>
        <ul>${G.point.bullets.map(b => `<li>${md(b)}</li>`).join("")}</ul>
      </div>
    </section>
    <div class="hero-stats">
      <div><b>2–3 wk → &lt; 1 day</b><span>report time vs manual</span></div>
      <div><b>${G.steps.length} steps</b><span>in 3 phases</span></div>
      <div><b>2 approvals</b><span>you stay in control</span></div>
    </div>
    ${G.phases.map((p, i) => `
      <section class="phase" aria-labelledby="ph-${p.id}">
        <div class="phase-head"><span class="phase-n">Phase ${i + 1}</span><h2 id="ph-${p.id}">${esc(p.title)}</h2><p>${md(p.text)}</p></div>
        <div class="grid">${G.steps.filter(s => s.phase === p.id).map(stepCard).join("")}</div>
      </section>`).join("")}
    <section class="phase"><div class="phase-head"><span class="phase-n">Help</span><h2>Answers</h2></div>
      <div class="grid">
        <a class="card alt" href="#faq" data-open><h3>❓ FAQ</h3><p>${G.faq.length} questions newcomers ask first.</p></a>
        <a class="card alt" href="#troubleshooting" data-open><h3>🛠 Troubleshooting</h3><p>${G.troubleshooting.length} symptoms with cause and fix.</p></a>
        <a class="card alt" href="#glossary" data-open><h3>📖 Glossary</h3><p>${G.glossary.length} terms in plain words.</p></a>
        <a class="card alt" href="#reference" data-open><h3>📐 Reference</h3><p>Scripts, PromQL, thresholds, file tree.</p></a>
      </div></section>`;
  }

  // ---------- modal views ----------
  function stepView(s) {
    const i = G.steps.indexOf(s), prev = G.steps[i - 1], next = G.steps[i + 1];
    const faq = G.faq.filter(f => f.step === s.id), ts = G.troubleshooting.filter(t => t.step === s.id);
    const phase = G.phases.find(p => p.id === s.phase);
    return `
    <nav class="mini" aria-label="Steps">${G.steps.map(x => `<a href="#${x.id}" class="${x.id === s.id ? "on" : ""}" title="${esc(x.title)}">${x.n}<span>${esc(x.short || x.title)}</span></a>`).join("")}</nav>
    <div class="detail">
      <article class="main">
        <p class="eyebrow">${esc(phase ? phase.title : "")} · Step ${s.n} of ${G.steps.length} · ⏱ ${esc(s.time)}</p>
        <h1 id="m-title">${esc(s.title)}</h1>
        <p class="owner">👤 ${esc(s.owner)}</p>
        <p class="lede">${md(s.summary)}</p>
        <div class="why"><b>Why this matters</b><p>${md(s.why)}</p></div>
        ${s.blocks.map(block).join("")}
        ${gallery(s.shots)}
        <h3>✅ Check before moving on</h3>
        <ul class="checks">${s.verify.map((v, k) => `<li><label><input type="checkbox" data-k="${s.id}-${k}"> ${md(v)}</label></li>`).join("")}</ul>
        <div class="pager">${prev ? `<a href="#${prev.id}">← ${esc(prev.short || prev.title)}</a>` : "<span></span>"}${next ? `<a href="#${next.id}">${esc(next.short || next.title)} →</a>` : `<a href="#home">Done: back to overview</a>`}</div>
      </article>
      <aside class="rail">
        <h4>Related FAQ</h4>${faq.length ? faq.map(f => `<details><summary>${md(f.q)}</summary><p>${md(f.a)}</p></details>`).join("") : '<p class="muted">None yet.</p>'}
        <h4>If something goes wrong</h4>${ts.length ? ts.map(t => `<details><summary>${md(t.symptom)}</summary><p><b>Cause:</b> ${md(t.cause)}</p><p><b>Fix:</b> ${md(t.fix)}</p></details>`).join("") : '<p class="muted">No known issues.</p>'}
        <a class="all" href="#troubleshooting">All troubleshooting →</a>
      </aside>
    </div>`;
  }
  const faqView = () => `<h1 id="m-title">❓ FAQ</h1><div class="list">${G.faq.map(f => `<details><summary>${md(f.q)}</summary><p>${md(f.a)}</p>
      <a class="small" href="#${f.step}">Step ${stepById(f.step).n}: ${esc(stepById(f.step).title)} →</a></details>`).join("")}</div>`;
  const tsView = () => `<h1 id="m-title">🛠 Troubleshooting</h1>
      <label class="filter">Filter by symptom <input id="tsf" type="search" placeholder="e.g. empty, Vault, lag"></label>
      <div class="tbl"><table id="tst"><thead><tr><th>Symptom</th><th>Cause</th><th>Fix</th><th>Step</th></tr></thead><tbody>
      ${G.troubleshooting.map(t => `<tr><td>${md(t.symptom)}</td><td>${md(t.cause)}</td><td>${md(t.fix)}</td><td><a href="#${t.step}">${stepById(t.step).n}. ${esc(stepById(t.step).short || stepById(t.step).title)}</a></td></tr>`).join("")}
      </tbody></table></div>`;
  const glossaryView = () => `<h1 id="m-title">📖 Glossary</h1><dl class="gloss">${G.glossary.map(([t, d]) => `<dt>${md(t)}</dt><dd>${md(d)}</dd>`).join("")}</dl>`;
  const refView = () => {
    const R = G.reference;
    return `<h1 id="m-title">📐 Reference</h1><h3>Scripts</h3>${table(["Script", "Role"], R.scripts)}
      <h3>Verified queries</h3>${code("promql / logql", R.promql)}
      <h3>Kafka health thresholds</h3>${table(["Metric", "Threshold"], R.kafkaThresholds)}
      <h3>Plugin file tree</h3>${code("text", R.tree)}`;
  };
  const VIEWS = { faq: faqView, troubleshooting: tsView, glossary: glossaryView, reference: refView };

  // ---------- modal ----------
  const modal = $("#modal"), body = $("#modal-body");
  let openedFromOverview = false, lastFocus = null;
  function openModal(html) {
    body.innerHTML = html;
    if (modal.hidden) { lastFocus = document.activeElement; modal.hidden = false; document.body.classList.add("lock"); }
    $(".modal-panel").scrollTop = 0;
    wire(body);
    $(".modal-close").focus();
  }
  function hideModal() {
    if (modal.hidden) return;
    modal.hidden = true; document.body.classList.remove("lock"); body.innerHTML = "";
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }
  function closeModal() {
    // Return to the overview without growing history when the modal was opened from it.
    if (openedFromOverview) { openedFromOverview = false; history.back(); }
    else { try { history.replaceState(null, "", "#home"); } catch (e) { location.hash = "home"; } hideModal(); }
  }

  // ---------- search ----------
  const index = [];
  G.steps.forEach(s => index.push({ t: `${s.n}. ${s.title}`, k: "Step", h: s.id, body: JSON.stringify(s) }));
  G.faq.forEach(f => index.push({ t: f.q, k: "FAQ", h: "faq", body: f.q + f.a }));
  G.troubleshooting.forEach(t => index.push({ t: t.symptom, k: "Fix", h: "troubleshooting", body: t.symptom + t.cause + t.fix }));
  G.glossary.forEach(([a, b]) => index.push({ t: a, k: "Term", h: "glossary", body: a + b }));
  function search(q) {
    const box = $("#results"); q = q.trim().toLowerCase();
    if (!q) { box.hidden = true; return; }
    const hits = index.filter(x => x.body.toLowerCase().includes(q)).slice(0, 8);
    box.innerHTML = hits.length ? hits.map(x => `<a href="#${x.h}" data-open><span class="k">${x.k}</span>${md(x.t)}</a>`).join("") : '<p class="muted">No results</p>';
    box.hidden = false;
  }

  // ---------- router ----------
  function route() {
    const h = (location.hash || "#home").slice(1) || "home";
    const s = stepById(h);
    if (s) { openModal(stepView(s)); document.title = `${s.title} · ${G.title}`; }
    else if (VIEWS[h]) { openModal(VIEWS[h]()); document.title = `${h[0].toUpperCase() + h.slice(1)} · ${G.title}`; }
    else { hideModal(); openedFromOverview = false; document.title = G.title; }
    $("#results").hidden = true;
  }

  // ---------- behaviour ----------
  function copyText(btn, text) {
    const done = () => { btn.textContent = "Copied ✓"; btn.classList.add("ok"); setTimeout(() => { btn.textContent = "Copy"; btn.classList.remove("ok"); }, 1300); };
    const fallback = () => {
      const el = btn.parentElement.querySelector("[data-copy]") || btn.closest(".code").querySelector("[data-copy]");
      const r = document.createRange(); r.selectNodeContents(el);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); btn.textContent = "Press ⌘C";
    };
    try { navigator.clipboard.writeText(text).then(done, fallback); } catch (e) { fallback(); }
  }
  function enhanceInlineCode(root) {
    // Inline code that looks like a command, path or prompt gets a small copy button.
    $$("p code, td code, li code, .why code, .tree-card code", root).forEach(c => {
      if (c.dataset.copy !== undefined || c.closest(".point,.card") || c.nextElementSibling?.classList.contains("icopy")) return;
      const t = c.textContent;
      if (t.length < 8 || !/[\s/._-]/.test(t)) return;
      const b = document.createElement("button");
      b.type = "button"; b.className = "icopy"; b.setAttribute("aria-label", `Copy ${t}`); b.textContent = "⧉";
      b.onclick = e => { e.preventDefault(); e.stopPropagation(); copyText(b, t); };
      c.after(b);
    });
  }
  function wire(root) {
    $$(".copy", root).forEach(b => b.onclick = () => {
      const el = (b.closest(".code") || b.parentElement).querySelector("[data-copy]");
      copyText(b, el.textContent);
    });
    enhanceInlineCode(root);
    $$(".shot img", root).forEach(img => {
      const miss = () => img.closest(".shot").classList.add("missing");
      img.onerror = miss; if (img.complete && !img.naturalWidth) miss();
    });
    $$(".shot-btn", root).forEach(b => b.onclick = () => {
      const f = b.closest(".shot"); if (f.classList.contains("missing")) return;
      const lb = $("#lightbox"); lb.querySelector("img").src = f.dataset.src;
      lb.querySelector("p").textContent = f.querySelector("figcaption").textContent; lb.hidden = false; lb.querySelector("button").focus();
    });
    $$(".checks input", root).forEach(c => {
      try { c.checked = localStorage.getItem("aps:" + c.dataset.k) === "1"; } catch (e) { }
      c.onchange = () => { try { localStorage.setItem("aps:" + c.dataset.k, c.checked ? "1" : "0"); } catch (e) { } };
    });
    const f = $("#tsf", root);
    if (f) f.oninput = () => $$("#tst tbody tr", root).forEach(r => r.hidden = !r.textContent.toLowerCase().includes(f.value.toLowerCase()));
  }

  $("#overview").innerHTML = overview();
  wire($("#overview"));
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href^='#']");
    if (a && modal.hidden && a.getAttribute("href") !== "#home") openedFromOverview = true;
    if (!e.target.closest(".search")) $("#results").hidden = true;
  });
  $("#q").addEventListener("input", e => search(e.target.value));
  $(".modal-close").addEventListener("click", closeModal);
  modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (!$("#lightbox").hidden) { $("#lightbox").hidden = true; return; }
      if (!modal.hidden) { closeModal(); return; }
      $("#results").hidden = true;
    }
    if (e.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) { e.preventDefault(); $("#q").focus(); }
    if (!modal.hidden && e.key === "Tab") {       // keep focus inside the modal
      const f = $$("a[href],button,input,summary", $(".modal-panel")).filter(x => x.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  $("#lightbox").addEventListener("click", e => { if (e.target.id === "lightbox" || e.target.tagName === "BUTTON") $("#lightbox").hidden = true; });
  window.addEventListener("hashchange", route);
  route();
})();
