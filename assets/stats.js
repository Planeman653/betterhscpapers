/* Better HSC Papers — "Statistics": what the signed-in user has marked done, per subject, with an Excel export. */
(function () {
  "use strict";
  const A = window.HSCAuth;
  const { esc, nm, md, dpChips } = window.HSCRender;
  const $ = (id) => document.getElementById(id);
  const NAMES = { standard2: "Mathematics Standard 2", advanced: "Mathematics Advanced", extension1: "Mathematics Extension 1", extension2: "Mathematics Extension 2", physics: "Physics", chemistry: "Chemistry", biology: "Biology" };
  const COURSES = Object.keys(NAMES);
  const short = (c) => NAMES[c].replace("Mathematics ", "");
  const DIFF = ["", "Easy", "Moderate", "Medium", "Hard", "Very hard"];
  // which question banks an id can live in (some questions were moved between the maths courses)
  const HOMES = { std2: ["standard2"], adv: ["advanced", "extension1"], ext1: ["extension1", "advanced", "extension2"], ext2: ["extension2", "extension1", "advanced"], phys: ["physics"], chem: ["chemistry"], bio: ["biology"] };
  const toast = (m) => { const t = $("toast"); t.textContent = m; t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => (t.style.display = "none"), 2600); };
  const get = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  let course = get("hscq:statCourse", ""), year = "all", dpShow = "todo", listDiff = 0, listTopic = "", listN = 25, tok = 0;
  const banks = {}, syls = {}, loaded = {};
  const done = () => (A.progress && A.progress.done) || {};
  const doneAt = (id) => ((A.progress && A.progress.doneAt) || {})[id] || 0;

  // one subject's questions (static bank + live community questions + admin edits)
  function bank(c) {
    if (!banks[c]) banks[c] = (async () => {
      const [b, live, syl] = await Promise.all([
        fetch("data/build/" + c + ".json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("Couldn't load " + NAMES[c]); return r.json(); }),
        A.liveFor ? A.liveFor(c).catch(() => null) : null,
        fetch("data/syllabus/" + c + ".json").then((r) => r.json()),
      ]);
      const lv = live || { submissions: [], overrides: {} }, byId = Object.fromEntries(lv.submissions.map((x) => [x._id, x])), map = {}, typed = {};
      for (const q of b.questions) {
        if (q.submission_id && live) { const x = byId[q.submission_id]; if (!x || (x.updated || 0) > (q.from_updated || 0)) continue; typed[x._id] = true; }
        const o = lv.overrides[q.id];
        if (o && o.deleted) continue;
        const p = b.papers[q.paper] || {};
        map[q.id] = { ...q, ...((o && o.fields) || {}), _src: q.source || `${p.label || q.paper}, ${q.ref}` };
      }
      for (const x of lv.submissions) {
        const o = lv.overrides["fs-" + x._id];
        if (!typed[x._id] && !(o && o.deleted)) map["fs-" + x._id] = { ...x, ...((o && o.fields) || {}), id: "fs-" + x._id, _src: x.source || "Community question" };
      }
      syls[c] = syl;
      return (loaded[c] = Object.values(map));
    })().catch((e) => { delete banks[c]; throw e; });
    return banks[c];
  }
  const needed = () => {
    const s = new Set();
    for (const id of Object.keys(done())) for (const c of HOMES[id.split("-")[0]] || COURSES) s.add(c);
    return [...s];
  };

  const yearOf = (q) => ((q.dotpoints || []).some((d) => !d.startsWith("11.")) ? "12" : "11");
  const multiYear = (c) => syls[c].years.length > 1;
  const inYear = (c, q) => year === "all" || !multiYear(c) || yearOf(q) === year;
  const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);
  const pctText = (n, d) => (d && n && pct(n, d) === 0 ? "<1%" : pct(n, d) + "%");
  const marks = (l) => l.reduce((a, q) => a + (+q.marks || 0), 0);
  const nDone = (l) => l.filter((q) => done()[q.id]).length;
  // every syllabus dot point of a subject with its questions
  function dotpoints(c, qs) {
    const by = {};
    for (const q of qs) for (const d of q.dotpoints || []) (by[d] = by[d] || []).push(q);
    const out = [];
    for (const y of syls[c].years) for (const t of y.topics) for (const s of t.subtopics) for (const p of s.dotpoints)
      out.push({ id: p.id, text: p.text, year: String(y.year), topic: t, sub: s, qs: by[p.id] || [] });
    return out;
  }

  /* ---------------- charts ---------------- */
  // parts: [{label, value, color}]; drawn as a ring with 2px gaps, legend beside it
  function donut(parts, big, small, label) {
    const total = parts.reduce((a, p) => a + p.value, 0), R = 52, C = 2 * Math.PI * R;
    const shown = parts.filter((p) => p.value);
    let at = 0;
    const arcs = shown.map((p) => {
      const len = (C * p.value) / total, gap = shown.length > 1 ? Math.min(2, len / 2) : 0;
      const s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${p.color}" stroke-width="18" stroke-dasharray="${len - gap} ${C - len + gap}" stroke-dashoffset="${-at}"><title>${p.label}: ${p.value} (${pctText(p.value, total)})</title></circle>`;
      at += len; return s;
    }).join("");
    return `<div class="donut"><svg viewBox="0 0 140 140" role="img" aria-label="${label}"><circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--line)" stroke-width="18"/><g transform="rotate(-90 70 70)">${arcs}</g>
      <text x="70" y="70" text-anchor="middle" class="d-big">${big}</text><text x="70" y="88" text-anchor="middle" class="d-small">${small}</text></svg>
      <ul class="legend">${parts.map((p) => `<li><i style="background:${p.color}"></i><span>${p.label}</span><b>${p.value}</b></li>`).join("")}</ul></div>`;
  }
  const bar = (label, n, d, color) => `<div class="hbar"><span class="hb-l">${label}</span><span class="hb-t" title="${n} of ${d} done"><i style="width:${n ? Math.max(1, (100 * n) / (d || 1)) : 0}%${color ? ";background:" + color : ""}"></i></span><span class="hb-v">${n}/${d} · ${pctText(n, d)}</span></div>`;

  // questions ticked per week for the last 8 weeks (only ticks made since dates started being recorded)
  function activity(list) {
    const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const weeks = [...Array(8)].map((_, i) => { const s = new Date(monday); s.setDate(s.getDate() - 7 * (7 - i)); return { s, n: 0 }; });
    let dated = 0;
    for (const q of list) {
      const t = doneAt(q.id); if (!t) continue;
      dated++;
      for (let i = 7; i >= 0; i--) if (t >= weeks[i].s.getTime()) { weeks[i].n++; break; }
    }
    if (!dated) return `<p class="soft">No dated ticks yet. Questions you mark done from now on will appear here.</p>`;
    const max = Math.max(1, ...weeks.map((w) => w.n)), fmt = (d) => d.toLocaleDateString("en-AU", { day: "numeric", month: "short" });
    return `<div class="weeks">${weeks.map((w) => `<div class="wk" title="Week of ${fmt(w.s)}: ${w.n} done"><b>${w.n || ""}</b><span><i style="height:${(100 * w.n) / max}%"></i></span><em>${fmt(w.s)}</em></div>`).join("")}</div>`
      + (dated < list.length ? `<p class="soft small">${list.length - dated} ticked before dates were recorded aren't shown.</p>` : "");
  }

  /* ---------------- page ---------------- */
  const seg = (name, cur, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-${name}="${v}" class="${String(cur) === v ? "on" : ""}">${l}</button>`).join("")}</div>`;

  function draw() {
    const c = course, all = loaded[c];
    if (!all) return;
    const qs = all.filter((q) => inYear(c, q)), got = qs.filter((q) => done()[q.id]);
    const dps = dotpoints(c, qs).filter((p) => year === "all" || !multiYear(c) || p.year === year);
    const live = dps.filter((p) => p.qs.length);
    for (const p of live) p.n = nDone(p.qs);
    const started = live.filter((p) => p.n), finished = live.filter((p) => p.n === p.qs.length), todo = live.filter((p) => !p.n);
    const open = new Set([...document.querySelectorAll("#stats details[open]")].map((d) => d.dataset.key));

    const chips = `<div class="chips">${COURSES.map((x) => {
      const n = loaded[x] ? nDone(loaded[x]) : 0;
      return `<button type="button" class="chip${x === c ? " on" : ""}" data-course="${x}">${short(x)}${n ? ` <b>${n}</b>` : ""}</button>`;
    }).join("")}</div>`;
    const tiles = [[got.length, `of ${qs.length} questions done`], [marks(got), `of ${marks(qs)} marks done`],
      [started.length, `of ${live.length} dot points started`], [todo.length, "dot points not started"]];
    const byDiff = [1, 2, 3, 4, 5].map((i) => ({ i, all: qs.filter((q) => q.difficulty === i), label: DIFF[i], color: `var(--o${i})` }));
    const kinds = [["mc", "Multiple choice"], ["written", "Written"]].map(([k, l]) => [l, qs.filter((q) => q.kind === k)]);
    const topics = new Map(), dpTopic = {};   // a question counts towards the topic of its first dot point
    for (const p of live) { dpTopic[p.id] = p.topic.id; if (!topics.has(p.topic.id)) topics.set(p.topic.id, { t: p.topic, qs: [] }); }
    for (const q of qs) { const x = topics.get(dpTopic[(q.dotpoints || [])[0]]); if (x) x.qs.push(q); }
    const topicList = [...topics.values()].sort((a, b) => a.t.id.localeCompare(b.t.id, undefined, { numeric: true }));

    // dot points, grouped by topic
    const want = { todo: (p) => !p.n, part: (p) => p.n && p.n < p.qs.length, done: (p) => p.n === p.qs.length, all: () => true }[dpShow];
    let dpHtml = "";
    for (const { t } of topicList) {
      const l = live.filter((p) => p.topic.id === t.id && want(p));
      if (!l.length) continue;
      dpHtml += `<details class="dp-group" data-key="${t.id}" ${open.has(t.id) ? "open" : ""}><summary><span>${nm(t.name)}</span><b>${l.length}</b></summary>${l.map((p) =>
        `<div class="dp-row"><div><b class="dpid">${p.id}</b> ${md(p.text, true)}</div><span class="hb-t"><i style="width:${(100 * p.n) / p.qs.length}%"></i></span><span class="hb-v">${p.n}/${p.qs.length}</span><a class="mini" href="${c}.html?dp=${p.id}">Practise</a></div>`).join("")}</details>`;
    }

    // completed questions, newest tick first
    const list = got.filter((q) => (!listDiff || q.difficulty === listDiff) && (!listTopic || dpTopic[(q.dotpoints || [])[0]] === listTopic))
      .sort((a, b) => doneAt(b.id) - doneAt(a.id) || String((a.dotpoints || [])[0]).localeCompare(String((b.dotpoints || [])[0]), undefined, { numeric: true }));
    const items = list.slice(0, listN).map((q) => `<article class="q done-q">
        <details data-q="${esc(q.id)}" data-key="q-${esc(q.id)}" ${open.has("q-" + q.id) ? "open" : ""}><summary><span class="grow">${esc(q._src)}</span><span class="soft">${q.marks} mark${q.marks === 1 ? "" : "s"} · ${DIFF[q.difficulty] || ""}${doneAt(q.id) ? " · " + new Date(doneAt(q.id)).toLocaleDateString("en-AU", { day: "numeric", month: "short" }) : ""}</span></summary><div class="q-body"></div></details>
        <div class="src">Dot point${(q.dotpoints || []).length > 1 ? "s" : ""} ${dpChips(c, q.dotpoints)}<span class="grow"></span><a class="mini" href="${c}.html#${encodeURIComponent(q.id)}">Open</a><button type="button" class="mini" data-undo="${esc(q.id)}">Unmark done</button></div></article>`).join("");

    $("stats").innerHTML = `${chips}
      <div class="row stats-tools">${multiYear(c) ? seg("year", year, [["all", "Year 11 + 12"], ["12", "Year 12"], ["11", "Year 11"]]) : ""}<span style="flex:1"></span>
        <button type="button" class="btn" data-xlsx="one">Export ${short(c)} (.xlsx)</button><button type="button" class="btn" data-xlsx="all">Export all my subjects</button></div>
      <div class="tiles">${tiles.map(([v, l]) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`).join("")}</div>
      <div class="cards2">
        <section class="box"><h2>Overall progress</h2>${donut([{ label: "Done", value: got.length, color: "var(--o3)" }, { label: "Left", value: qs.length - got.length, color: "var(--line)" }], pctText(got.length, qs.length), "done", "Questions done and left")}</section>
        <section class="box"><h2>Difficulty of what you've done</h2>${got.length ? donut(byDiff.map((d) => ({ label: d.label, value: nDone(d.all), color: d.color })), got.length, "done", "Completed questions by difficulty") : `<p class="soft">Nothing marked done in this subject yet.</p>`}</section>
        <section class="box"><h2>Done at each difficulty</h2>${byDiff.map((d) => bar(d.label, nDone(d.all), d.all.length, d.color)).join("")}<h2 class="sub-h">By question type</h2>${kinds.map(([l, k]) => bar(l, nDone(k), k.length)).join("")}</section>
        <section class="box"><h2>Done per week</h2>${activity(got)}</section>
        <section class="box wide"><h2>${c === "physics" || c === "chemistry" || c === "biology" ? "Modules" : "Topics"}</h2>${topicList.filter((x) => x.qs.length).map((x) => bar(nm(x.t.name), nDone(x.qs), x.qs.length)).join("")}</section>
        <section class="box wide"><h2>Syllabus dot points</h2><p class="soft small">${todo.length} not started · ${started.length - finished.length} in progress · ${finished.length} with every question done</p>
          ${seg("dp", dpShow, [["todo", "Not started"], ["part", "In progress"], ["done", "Completed"], ["all", "All"]])}${dpHtml || `<p class="soft">None.</p>`}</section>
        <section class="box wide"><h2>Completed questions (${got.length})</h2>
          <div class="row"><select id="list-diff" aria-label="Difficulty"><option value="0">All difficulties</option>${[1, 2, 3, 4, 5].map((i) => `<option value="${i}" ${listDiff === i ? "selected" : ""}>${DIFF[i]}</option>`).join("")}</select>
          <select id="list-topic" aria-label="Topic"><option value="">All topics</option>${topicList.map((x) => `<option value="${x.t.id}" ${listTopic === x.t.id ? "selected" : ""}>${esc(plain(x.t.name))}</option>`).join("")}</select></div>
          ${items || `<p class="soft">${got.length ? "None match." : `Press <b>Mark done</b> on a question on the <a href="${c}.html">${short(c)} page</a>.`}</p>`}
          ${list.length > listN ? `<button type="button" class="btn" data-more>Show more (${list.length - listN} left)</button>` : ""}</section>
      </div>`;
    $("stats").querySelectorAll("details[data-q][open]").forEach(fill);
  }
  // render a completed question only when it's opened
  function fill(d) {
    const box = d.querySelector(".q-body"), q = (loaded[course] || []).find((x) => x.id === d.dataset.q);
    if (!q || box.innerHTML) return;
    const imgs = (l) => (l || []).map((s) => `<img src="${esc(s)}" alt="Diagram" loading="lazy">`).join("");
    const prev = (q.prev || []).filter((x) => x.dropped == null).map((x) => `<div class="prev-part"><div class="prev-ref">${esc(x.ref)}</div>${md(x.question)}${imgs(x.images)}</div>`).join("");
    const opts = q.kind === "mc" && (q.options || []).some((o) => String(o).trim()) ? `<div class="opts">${q.options.map((o, i) => `<div><b>(${"ABCD"[i]})</b><span>${md(o, true)}</span></div>`).join("")}</div>` : "";
    box.innerHTML = prev + md(q.question) + imgs(q.images) + opts;
  }

  /* ---------------- Excel export: syllabus down the left, difficulty across ---------------- */
  // syllabus text has a little LaTeX in it; make it readable in a spreadsheet
  const plain = (s) => String(s).replace(/\\(?:left|right)/g, "").replace(/\\(?:d|t)?frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)").replace(/\\sqrt\{([^{}]*)\}/g, "√($1)")
    .replace(/\\(times|cdot)/g, "×").replace(/\\pi/g, "π").replace(/\\theta/g, "θ").replace(/\\int/g, "∫").replace(/\\(?:geq|ge)\b/g, "≥").replace(/\\(?:leq|le)\b/g, "≤").replace(/\\neq/g, "≠")
    .replace(/\\(?:rightarrow|to)\b/g, "→").replace(/\\infty/g, "∞").replace(/\\(?:overline|text|mathrm)\{([^{}]*)\}/g, "$1").replace(/[_^]\{([^{}]*)\}/g, "$1").replace(/\\([a-zA-Z]+)/g, "$1").replace(/[$\\{}]/g, "");
  let excel;
  const loadExcel = () => excel || (excel = new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js";
    s.onload = () => ok(window.ExcelJS); s.onerror = () => { excel = null; s.remove(); no(new Error("Couldn't load the Excel library")); };
    document.head.appendChild(s);
  }));
  function sheet(wb, c) {
    const ws = wb.addWorksheet(short(c), { views: [{ state: "frozen", xSplit: 3, ySplit: 1 }] });
    const widths = [30, 34, 10, 70, 8, 11, 9, 8, 11, 12, 12, 9];
    ws.columns = widths.map((width) => ({ width }));
    const style = (row, fill, bold) => row.eachCell({ includeEmpty: true }, (cell, i) => {
      cell.font = { name: "Arial", size: 10, bold };
      cell.alignment = { vertical: "top", wrapText: i <= 4, horizontal: i > 4 ? "center" : "left" };
      cell.border = { bottom: { style: "thin", color: { argb: "FFD0D0D0" } } };
      if (fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    });
    style(ws.addRow(["Topic / module", "Subtopic", "Dot point", "Description", ...DIFF.slice(1), "Total done", "Available", "% done"]), "FFBFBFBF", true);
    const cells = (qs) => {
      const got = qs.filter((q) => done()[q.id]);
      return [...[1, 2, 3, 4, 5].map((i) => got.filter((q) => q.difficulty === i).length), got.length, qs.length, qs.length ? got.length / qs.length : 0];
    };
    const add = (vals, fill, bold) => { const r = ws.addRow(vals); style(r, fill, bold); r.getCell(12).numFmt = "0%"; };
    const dps = dotpoints(c, loaded[c]);
    for (const tid of [...new Set(dps.map((p) => p.topic.id))]) {
      const l = dps.filter((p) => p.topic.id === tid), name = plain(l[0].topic.name);
      for (const p of l) add([name, plain(p.sub.name), p.id, plain(p.text), ...cells(p.qs)]);
      add([name + " — total", "", "", "", ...cells([...new Set(l.flatMap((p) => p.qs))])], "FFE7E7E7", true);
    }
    add(["All questions", "", "", "", ...cells(loaded[c])], "FFBFBFBF", true);
    ws.addRow([]);
    ws.addRow(["Difficulty columns count the questions you've marked done. A question with several dot points appears on each of those rows, but only once in the totals."]).getCell(1).font = { name: "Arial", size: 9, italic: true };
  }
  async function exportXlsx(which) {
    try {
      const list = which === "one" ? [course] : COURSES.filter((c) => loaded[c] && nDone(loaded[c]));
      if (!list.length) { toast("Nothing marked done yet"); return; }
      const Excel = await loadExcel(), wb = new Excel.Workbook();
      list.forEach((c) => sheet(wb, c));
      const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = document.createElement("a");
      a.href = url; a.download = `HSC progress - ${which === "one" ? short(course) : "all subjects"} - ${new Date().toLocaleDateString("en-CA")}.xlsx`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) { toast("Export failed — " + e.message); }
  }

  async function render() {
    const gate = $("gate");
    gate.hidden = true;
    if (!A.enabled || !A.user) {
      $("stats").innerHTML = ""; gate.hidden = false;
      gate.innerHTML = A.enabled ? `<span>Sign in to see your statistics.</span><button class="btn primary" type="button" id="g-in">Sign in</button>` : "<span>Logins aren't switched on yet.</span>";
      if ($("g-in")) $("g-in").onclick = () => A.signIn();
      return;
    }
    const my = ++tok;
    try {
      await Promise.all([...new Set([...needed(), ...(course ? [course] : [])])].map(bank));
      if (!NAMES[course]) course = COURSES.filter((c) => loaded[c]).sort((a, b) => nDone(loaded[b]) - nDone(loaded[a]))[0] || "advanced";
      await bank(course);
    } catch (e) { if (my === tok) $("stats").innerHTML = `<div class="none">${esc(e.message)}</div>`; return; }
    if (my === tok) draw();
  }

  document.addEventListener("DOMContentLoaded", () => {
    const root = $("stats");
    root.addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.course && !b.classList.contains("dp-chip")) {
        course = b.dataset.course; put("hscq:statCourse", course); year = "all"; listTopic = ""; listN = 25;
        if (!loaded[course]) root.querySelectorAll(".chips .chip").forEach((x) => x.classList.toggle("on", x === b));
        render(); return;
      }
      if (b.dataset.year) { year = b.dataset.year; listTopic = ""; draw(); }
      else if (b.dataset.dp) { dpShow = b.dataset.dp; draw(); }
      else if (b.dataset.xlsx) exportXlsx(b.dataset.xlsx);
      else if (b.hasAttribute("data-more")) { listN += 50; draw(); }
      else if (b.dataset.undo) {
        try { await A.setDone(b.dataset.undo, false); } catch (err) { toast("Couldn't save — " + err.message); return; }
        draw();
      }
    });
    root.addEventListener("change", (e) => {
      if (e.target.id === "list-diff") { listDiff = +e.target.value; listN = 25; draw(); }
      if (e.target.id === "list-topic") { listTopic = e.target.value; listN = 25; draw(); }
    });
    root.addEventListener("toggle", (e) => { if (e.target.dataset.q && e.target.open) fill(e.target); }, true);
    document.addEventListener("hscauth", render);
    A.ready.then(render);
  });
})();
