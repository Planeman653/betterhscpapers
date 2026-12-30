/* Better HSC Papers — course page app.  No build step. */
(function () {
  "use strict";
  const COURSE = document.body.dataset.course;
  const COURSE_NAME = {
    standard2: "Mathematics Standard 2",
    advanced: "Mathematics Advanced",
    extension1: "Mathematics Extension 1",
    extension2: "Mathematics Extension 2",
    physics: "Physics",
    chemistry: "Chemistry",
    biology: "Biology",
  }[COURSE];
  const SCIENCE = COURSE === "physics" || COURSE === "chemistry" || COURSE === "biology";
  const DIFF = ["", "Easy", "Moderate", "Medium", "Hard", "Very hard"];
  const store = {
    get(k, d) { try { const v = localStorage.getItem("hscq:" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("hscq:" + k, JSON.stringify(v)); } catch (e) {} },
  };

  const S = {
    syl: null, data: null, dp: {}, sub: {}, topic: {}, order: {},
    sel: new Set(),                       // selected dot point ids (all selected by default)
    diff: new Set([1, 2, 3, 4, 5]),
    kinds: new Set(["mc", "written"]),
    papers: new Set(),                    // UNselected paper ids (empty = every paper ticked)
    search: "",
    sort: "syllabus",
    group: "subtopic",
    showAnswers: store.get("showAnswers", false),
    hideEmpty: true,
    strictDp: store.get("strictDp", false),
    onlyY11: store.get("onlyY11", false),   // show just the questions whose dot points are all Year 11
    basket: new Set(store.get("basket:" + COURSE, [])),
    opened: new Set(),                    // per-question answers opened manually
    prevOpen: new Set(),                  // per-question "previous parts" opened
    show: store.get("showDone", store.get("hideDone", false) ? "todo" : "all"),   // all | todo | done
    perPage: store.get("perPage", 50),     // 0 = all
    page: 0,
    savedOnly: false,                     // show only the user's saved questions
    overrides: {},
  };
  const A = window.HSCAuth || { enabled: false, user: null, progress: { done: {}, flagged: {} } };
  const isDone = (id) => !!(A.user && A.progress && A.progress.done[id]);
  const isFlagged = (id) => !!(A.user && A.progress && A.progress.flagged[id]);
  const isSaved = (id) => !!(A.user && A.progress && A.progress.saved && A.progress.saved[id]);
  const canEdit = (q) => !!(A.user && (A.isAdmin || (q.live && q.owner === A.user.uid)));

  /* ---------------- markdown + maths ---------------- */
  const { esc, nm, md, dpChips } = window.HSCRender;

  /* ---------------- data ---------------- */
  async function load() {
    const [syl, data] = await Promise.all([
      fetch("data/syllabus/" + COURSE + ".json").then((r) => r.json()),
      fetch("data/build/" + COURSE + ".json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : { papers: {}, questions: [] })),
    ]);
    S.syl = syl; S.data = data;
    let n = 0;
    for (const y of syl.years) for (const t of y.topics) {
      S.topic[t.id] = { ...t, year: y.year };
      for (const s of t.subtopics) {
        S.sub[s.id] = { ...s, topic: t.id };
        for (const p of s.dotpoints) { S.dp[p.id] = { ...p, sub: s.id, topic: t.id }; S.order[p.id] = n++; }
      }
    }
    addMine(data);
    await mergeLive(data);
    S.sel = new Set(Object.keys(S.dp));     // everything is selected by default
    const multi = syl.years.length > 1;
    for (const q of data.questions) {
      if (multi && q.dotpoints.length > 1) {   // Year 12 dot points lead; Year 11 ones are minor tags
        q.dotpoints = [...q.dotpoints.filter((d) => !d.startsWith("11.")), ...q.dotpoints.filter((d) => d.startsWith("11."))];
        const f = S.dp[q.dotpoints[0]]; if (f) { q.topic = f.topic; q.subtopic = f.sub; }
      }
      q._order = S.order[q.dotpoints[0]] ?? 1e9;
      q._paper = data.papers[q.paper] || { label: q.paper, year: 0 };
      q._text = (q.question + " " + (q.options || []).join(" ") + " " + q._paper.label + " " + q.ref).toLowerCase();
    }
    for (const id of [...S.basket]) if (!data.questions.find((q) => q.id === id)) S.basket.delete(id);
  }

  // Questions the user wrote on submit.html are kept in this browser and shown alongside the bank.
  function addMine(data) {
    const live = new Set(data.questions.filter((q) => q.client_id).map((q) => q.client_id));   // already published for everyone
    const mine = store.get("mine", []).filter((m) => m && m.course === COURSE && !live.has(m.id) && m.dotpoints && m.dotpoints.some((d) => S.dp[d]));
    if (!mine.length) return;
    data.papers.mine = { id: "mine", course: COURSE, school: "Your questions", year: 9999, type: "", label: "Your questions", answers: "worked" };
    mine.forEach((m, i) => {
      const dps = m.dotpoints.filter((d) => S.dp[d]);
      data.questions.push({ ...m, dotpoints: dps, paper: "mine", mine: true, seq: i + 1, ref: m.ref || "Your question",
        topic: S.dp[dps[0]].topic, subtopic: S.dp[dps[0]].sub, images: m.images || [], answer_images: m.answer_images || [] });
    });
  }

  // Community questions published from submit.html (Firestore) and admin edits/deletions, merged in at load.
  async function mergeLive(data) {
    await Promise.race([A.ready, new Promise((r) => setTimeout(r, 4000))]);
    if (!A.enabled || !A.liveFor) return;
    let live;
    try { live = await A.liveFor(COURSE); } catch (e) { console.warn("live questions", e); return; }
    S.overrides = live.overrides;
    // typed-out copies (in the repo) of live photo submissions: shown while the original exists and hasn't been edited since
    const byId = Object.fromEntries(live.submissions.map((x) => [x._id, x]));
    const typed = {};
    data.questions = data.questions.filter((q) => {
      if (!q.submission_id) return true;
      const x = byId[q.submission_id];
      if (!x || (x.updated || 0) > (q.from_updated || 0)) return false;
      Object.assign(q, { fsid: x._id, owner: x.uid, live: true });
      typed[x._id] = true;
      return true;
    });
    const subs = live.submissions.filter((x) => !typed[x._id] && Array.isArray(x.dotpoints) && x.dotpoints.some((d) => S.dp[d]) && (x.question || (x.images || []).length));
    if (subs.length) {
      const pid = "community-" + COURSE;
      if (!data.papers[pid]) data.papers[pid] = { id: pid, course: COURSE, school: "Community", year: new Date().getFullYear(), type: "Submitted", label: "Community submissions", answers: "worked" };
      subs.sort((a, b) => (a.created || 0) - (b.created || 0)).forEach((x, i) => {
        const dps = x.dotpoints.filter((d) => S.dp[d]);
        data.questions.push({
          id: "fs-" + x._id, fsid: x._id, paper: pid, seq: 1000 + i, ref: "Community question", course: COURSE,
          kind: x.kind === "mc" ? "mc" : "written", marks: Math.max(1, +x.marks || 1), difficulty: Math.min(5, Math.max(1, +x.difficulty || 3)),
          dotpoints: dps, topic: S.dp[dps[0]].topic, subtopic: S.dp[dps[0]].sub,
          question: String(x.question || ""), options: Array.isArray(x.options) ? x.options.map(String) : undefined, correct: x.correct,
          answer: String(x.answer || ""), answer_type: x.answer_type, images: x.images || [], answer_images: x.answer_images || [],
          prev: Array.isArray(x.prev) ? x.prev : [], source: x.source || "Community question", credit: x.author, owner: x.uid, live: true,
        });
      });
    }
    data.questions = data.questions.filter((q) => !(live.overrides[q.id] && live.overrides[q.id].deleted));
    for (const q of data.questions) {
      const o = live.overrides[q.id];
      if (!o || !o.fields) continue;
      Object.assign(q, o.fields);
      q.edited = true;
      const dps = (q.dotpoints || []).filter((d) => S.dp[d]);
      if (dps.length) { q.dotpoints = dps; q.topic = S.dp[dps[0]].topic; q.subtopic = S.dp[dps[0]].sub; }
    }
  }

  /* ---------------- filtering ---------------- */
  function passesNonTopic(q) {
    if (!S.diff.has(q.difficulty)) return false;
    if (!S.kinds.has(q.kind)) return false;
    if (S.papers.has(q.paper)) return false;
    if (S.search) for (const w of S.search.split(/\s+/)) if (w && !q._text.includes(w)) return false;
    return true;
  }
  // every filter except "show completed / uncompleted" (the progress total counts these)
  function passesForProgress(q) {
    if (!passesNonTopic(q)) return false;
    if (A.user && S.savedOnly && !isSaved(q.id)) return false;
    if (S.syl.years.length > 1 && q.dotpoints.every((d) => d.startsWith("11.")) !== S.onlyY11) return false;
    if (S.sel.size !== Object.keys(S.dp).length) {
      if (!q.dotpoints.some((d) => S.sel.has(d))) return false;
      if (S.strictDp && !q.dotpoints.every((d) => S.sel.has(d))) return false;
    }
    return true;
  }
  function passes(q) {
    if (!passesForProgress(q)) return false;
    if (A.user && S.show !== "all" && isDone(q.id) !== (S.show === "done")) return false;
    return true;
  }
  function sorted(list) {
    const by = {
      syllabus: (a, b) => a._order - b._order || b._paper.year - a._paper.year || a.seq - b.seq,
      "diff-asc": (a, b) => a.difficulty - b.difficulty || a._order - b._order,
      "diff-desc": (a, b) => b.difficulty - a.difficulty || a._order - b._order,
      newest: (a, b) => b._paper.year - a._paper.year || a.paper.localeCompare(b.paper) || a.seq - b.seq,
      marks: (a, b) => a.marks - b.marks || a._order - b._order,
    }[S.sort];
    return list.slice().sort(by);
  }

  /* ---------------- sidebar ---------------- */
  function dpCounts() {
    const c = {};
    for (const q of S.data.questions) if (passesNonTopic(q)) for (const d of q.dotpoints) (c[d] = c[d] || new Set()).add(q.id);
    return c;
  }
  function buildTree() {
    const c = dpCounts();
    const root = document.getElementById("tree");
    const openState = new Set([...root.querySelectorAll("details[open]")].map((d) => d.dataset.key));
    const firstBuild = !root.dataset.built;
    let html = "";
    for (const y of S.syl.years) {
      let yHtml = "", ySet = new Set();
      for (const t of y.topics) {
        let tHtml = "", tSet = new Set();
        for (const s of t.subtopics) {
          let sHtml = "", sSet = new Set();
          for (const p of s.dotpoints) {
            const n = c[p.id] ? c[p.id].size : 0; if (n) c[p.id].forEach((x) => { sSet.add(x); tSet.add(x); ySet.add(x); });
            if (S.hideEmpty && !n) continue;
            sHtml += `<label class="dp ${n ? "" : "empty"}" title="${esc(p.text.replace(/\$/g, ""))}"><input type="checkbox" data-dp="${p.id}" ${S.sel.has(p.id) ? "checked" : ""}><span class="lbl"><span class="id">${p.id}</span> <span class="md-inline" data-md="${esc(p.text)}"></span></span><span class="cnt">${n}</span></label>`;
          }
          const sCount = sSet.size;
          if (S.hideEmpty && !sCount) continue;
          const key = "s" + s.id;
          const multi = !(s.name === t.name && t.subtopics.length === 1);
          tHtml += multi
            ? `<details class="lvl-sub" data-key="${key}" ${openState.has(key) ? "open" : ""}><summary><span class="caret">▸</span><input type="checkbox" data-group="${s.id}"><span class="lbl">${nm(s.name)}</span><span class="cnt">${sCount}</span></summary><div class="kids">${sHtml}</div></details>`
            : sHtml;
        }
        const tCount = tSet.size;
        if (S.hideEmpty && !tCount) continue;
        const key = "t" + t.id;
        yHtml += `<details class="lvl-topic" data-key="${key}" ${openState.has(key) ? "open" : ""}><summary><span class="caret">▸</span><input type="checkbox" data-group="${t.id}"><span class="lbl">${nm(t.name)}</span><span class="cnt">${tCount}</span></summary><div class="kids">${tHtml}</div></details>`;
      }
      const yCount = ySet.size;
      if (S.hideEmpty && !yCount) continue;
      const key = "y" + y.year;
      const open = firstBuild || openState.has(key);
      html += S.syl.years.length > 1
        ? `<details class="lvl-year" data-key="${key}" ${open ? "open" : ""}><summary><span class="caret">▸</span>${S.syl.years.length > 1 ? `<input type="checkbox" data-group="${y.year}" title="Select all Year ${y.year} dot points">` : ""}<span class="lbl">Year ${y.year}</span><span class="cnt">${yCount}</span></summary>${yHtml}</details>`
        : yHtml;
    }
    root.innerHTML = html || `<div class="none" style="padding:10px">No indexed questions yet.</div>`;
    root.dataset.built = "1";
    root.querySelectorAll(".md-inline").forEach((el) => { el.innerHTML = md(el.dataset.md, true); });
    syncGroupBoxes();
  }
  function dpsUnder(prefix) { return Object.keys(S.dp).filter((id) => id === prefix || id.startsWith(prefix + ".")); }
  function syncGroupBoxes() {
    document.querySelectorAll("#tree input[data-group]").forEach((box) => {
      const ids = dpsUnder(box.dataset.group);
      const on = ids.filter((i) => S.sel.has(i)).length;
      box.checked = on > 0 && on === ids.length;
      box.indeterminate = on > 0 && on < ids.length;
    });
  }
  function buildPapers() {
    const papers = Object.values(S.data.papers).sort((a, b) => b.year - a.year || a.school.localeCompare(b.school));
    const counts = {};
    for (const q of S.data.questions) counts[q.paper] = (counts[q.paper] || 0) + 1;
    const isBos = (p) => /bored of studies/i.test(p.school);
    const bos = papers.filter(isBos);
    const rows = papers.filter((p) => !isBos(p));
    const bosRow = bos.length ? `<label class="switch" style="font-size:13.5px;margin:3px 0"><input type="checkbox" data-paper-group="bos" data-ids="${bos.map((p) => p.id).join(",")}" ${bos.every((p) => !S.papers.has(p.id)) ? "checked" : ""}> Bored of Studies trials <span class="cnt" style="color:var(--faint)">${bos.reduce((n, p) => n + (counts[p.id] || 0), 0)}</span></label>` : "";
    document.getElementById("papers").innerHTML = papers.length
      ? bosRow + rows.map((p) => `<label class="switch" style="font-size:13.5px;margin:3px 0"><input type="checkbox" data-paper="${p.id}" ${!S.papers.has(p.id) ? "checked" : ""}> ${esc(p.label)}${p.course !== COURSE ? ` <span class="cnt">(${esc(shortCourse(p.course))} paper)</span>` : ""} <span class="cnt" style="color:var(--faint)">${counts[p.id] || 0}</span></label>`).join("")
      : `<span class="cnt">None yet</span>`;
  }
  const shortCourse = (c) => ({ standard2: "Std 2", advanced: "Adv", extension1: "Ext 1", extension2: "Ext 2", physics: "Physics", chemistry: "Chemistry", biology: "Biology" }[c] || c);

  /* ---------------- main document ---------------- */
  function qHtml(q, num) {
    const p = q._paper;
    const opts = q.kind === "mc" && (q.options || []).some((o) => String(o).trim()) ? (() => {
      const short = q.options.every((o) => o.includes("![") || o.replace(/\$[^$]*\$/g, "xxxx").length < 38);
      return `<div class="opts ${short ? "short" : ""}">${q.options.map((o, i) => {
        const L = "ABCD"[i];
        return `<div class="${(S.showAnswers || S.opened.has(q.id)) && q.correct === L ? "correct" : ""}"><b>(${L})</b><span>${md(o, true)}</span></div>`;
      }).join("")}</div>`;
    })() : "";
    const imgs = (q.images || []).map((s) => `<img src="${esc(s)}" alt="Diagram for ${esc(q.ref)}" loading="lazy">`).join("");
    const show = S.showAnswers || S.opened.has(q.id);
    const ansImgs = (q.answer_images || []).map((s) => `<img src="${esc(s)}" alt="Solution diagram" loading="lazy">`).join("");
    const ansLabel = ansLabelOf(q);
    const ans = show ? `<div class="ans"><div class="ans-label">${ansLabel}${q.kind === "mc" && q.correct ? " — " + q.correct : ""}</div><div class="ans-body">${q.kind === "mc" && q.answer.replace(/\*/g, "").trim() === q.correct ? "" : md(q.answer)}${ansImgs}</div></div>` : "";
    const prev = q.prev || [];
    const prevShown = S.prevOpen.has(q.id);
    const prevBtn = prev.length ? `<button class="prev-btn${prevShown ? " on" : ""}" data-prev="${q.id}" aria-expanded="${prevShown}">${prevShown ? "Hide" : "Show"} previous part${prev.length === 1 ? "" : "s"} (${prev.length})</button>` : "";
    const prevBlock = prev.length && prevShown ? `<div class="prev-parts"><div class="prev-label">Earlier parts of this question${q.mine || q.source ? "" : " — " + esc(p.label)}</div>${prev.map(prevHtml).join("")}</div>` : "";
    return `<article class="q${isDone(q.id) ? " is-done" : ""}" id="${q.id}">
      <div class="q-head"><span class="q-title">Question ${num} <span class="marks">(${q.marks} mark${q.marks === 1 ? "" : "s"})</span></span>
        <span class="diff d${q.difficulty}" title="Difficulty ${q.difficulty}/5 — ${DIFF[q.difficulty]}">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= q.difficulty ? "f" : ""}"></i>`).join("")}&nbsp;${DIFF[q.difficulty]}</span>
        <span class="grow"></span>
        <span class="q-actions"><span class="q-row"><span class="png-btns"><button type="button" class="icon-btn" data-png="copy" data-qid="${q.id}" title="Copy as image" aria-label="Copy question as image">${ICON_COPY}</button><button type="button" class="icon-btn" data-png="save" data-qid="${q.id}" title="Download as PNG" aria-label="Download question as PNG">${ICON_DL}</button></span><label class="pick"><input type="checkbox" data-pick="${q.id}" ${S.basket.has(q.id) ? "checked" : ""}> Add to PDF</label></span>${prevBtn}</span></div>
      ${A.enabled ? `<div class="q-tools"><button class="mini done-btn${isDone(q.id) ? " on" : ""}" data-done="${q.id}" title="Tick off questions you've done">${isDone(q.id) ? "✓ Done" : "Mark done"}</button><button class="mini save-btn${isSaved(q.id) ? " on" : ""}" data-save="${q.id}" title="Save to your question bank">${isSaved(q.id) ? "★ Saved" : "☆ Save"}</button>${canEdit(q) ? `<a class="mini" href="submit.html?edit=${encodeURIComponent(q.id)}&amp;course=${COURSE}">Edit</a><button class="mini danger" data-qdel="${q.id}">Delete</button>` : ""}${q.edited && A.isAdmin ? '<span class="tag">Edited</span>' : ""}</div>` : ""}
      ${prevBlock}<div class="q-body">${md(q.question)}${imgs}</div>${opts}
      <div class="src">${q.mine ? '<span class="tag">Yours</span> ' : q.source ? '<span class="tag">Community</span> ' : ""}Source: ${sourceOf(q)}${q.kind === "mc" ? " (multiple choice)" : ""} · Dot point${q.dotpoints.length > 1 ? "s" : ""} ${dpChips(COURSE, q.dotpoints)}</div>
      ${S.showAnswers ? "" : `<div class="ans-toggle"><button class="linkish" data-ans="${q.id}">${show ? "Hide" : "Show"} ${ansLabel.toLowerCase()}</button></div>`}
      ${ans}${A.enabled ? `<button class="report-btn${isFlagged(q.id) ? " on" : ""}" data-flag="${q.id}" title="${isFlagged(q.id) ? "You reported this question" : "Report a problem with this question"}" aria-label="Report a problem with this question">⚠</button>` : ""}</article>`;
  }

  /* ---------------- copy / download one question as a PNG ---------------- */
  const ICON_COPY = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const ICON_DL = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';
  let h2i = null, fontCss = null;
  function loadH2I() {
    if (!h2i) h2i = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js";
      s.onload = () => res(window.htmlToImage); s.onerror = () => { h2i = null; rej(new Error("load")); };
      document.head.appendChild(s);
    });
    return h2i;
  }
  // a clean copy of the question card as shown (earlier parts / answer included if open), without the buttons
  async function questionPng(id) {
    const art = document.getElementById(id);
    const lib = await loadH2I();
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;left:-10000px;top:0;pointer-events:none";
    const card = document.createElement("div");
    card.className = "png-card";
    card.style.width = Math.max(560, Math.min(art.offsetWidth, 820)) + "px";
    const c = art.cloneNode(true);
    c.removeAttribute("id"); c.classList.remove("is-done");
    c.querySelectorAll(".q-actions, .q-tools, .ans-toggle, .report-btn, .dp-reveals, .src .dps, .src .tag, details:not([open])").forEach((n) => n.remove());
    c.querySelectorAll("img[loading]").forEach((n) => n.removeAttribute("loading"));
    const src = c.querySelector(".src");
    if (src) src.innerHTML = src.innerHTML.replace(/\s*·\s*Dot points?\s*$/, "");
    card.appendChild(c);
    card.insertAdjacentHTML("beforeend", '<div class="png-foot">Better HSC Papers</div>');
    wrap.appendChild(card); document.body.appendChild(wrap);
    try {
      await Promise.all([...card.querySelectorAll("img")].map((im) => im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })));
      if (fontCss == null) fontCss = await lib.getFontEmbedCSS(card).catch(() => "");
      return await lib.toBlob(card, { pixelRatio: 2, backgroundColor: "#ffffff", fontEmbedCSS: fontCss || undefined, cacheBust: false });
    } finally { wrap.remove(); }
  }
  async function pngAction(btn) {
    const id = btn.dataset.qid, name = `${COURSE}-${id}.png`.replace(/[^\w.-]+/g, "-");
    btn.disabled = true;
    try {
      if (btn.dataset.png === "copy" && navigator.clipboard && window.ClipboardItem) {
        // pass the promise straight to ClipboardItem so Safari keeps the click's permission
        await navigator.clipboard.write([new ClipboardItem({ "image/png": questionPng(id) })]);
        alertBox("Question copied as an image.");
      } else {
        const blob = await questionPng(id);
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        if (btn.dataset.png === "copy") alertBox("Copying images isn't supported in this browser, so it was downloaded instead.");
      }
    } catch (e) { alertBox("Couldn't make the image — try again."); }
    finally { btn.disabled = false; }
  }

  function ansLabelOf(q) {
    // an explicit per-question answer_type wins; otherwise science papers are "Sample answer"
    if (q.answer_type) return q.answer_type === "short" ? "Answer" : q.answer_type === "sample" ? "Sample answer" : "Worked solution";
    const t = q._paper.answers;
    return t === "short" ? "Answer" : SCIENCE || t === "sample" ? "Sample answer" : "Worked solution";
  }
  function sourceOf(q) {
    if (q.mine) return `Your question${q.source ? " · " + esc(q.source) : ""} · <a href="submit.html?edit=${encodeURIComponent(q.id)}">Edit</a>`;
    if (q.source) return `${esc(q.source)}${q.credit ? " · submitted by " + esc(q.credit) : ""}${q.live && A.user && q.owner === A.user.uid ? ' · <span class="tag">Yours</span>' : ""}${q.issue ? ` · <a href="https://github.com/Planeman653/betterhscpapers/issues/${+q.issue}" title="Edit or report this question">#${+q.issue}</a>` : ""}`;
    return `${esc(q._paper.label)}, ${esc(q.ref)}`;
  }

  function prevHtml(x) {
    if (x.dropped != null) return `<div class="prev-part dropped"><div class="prev-ref">${esc(x.ref)}</div><div class="prev-note">Not included on this site${x.dropped ? ": " + esc(x.dropped) : ""}.</div></div>`;
    const opts = x.kind === "mc" && (x.options || []).some((o) => String(o).trim()) ? `<div class="opts">${x.options.map((o, i) => `<div><b>(${"ABCD"[i]})</b><span>${md(o, true)}</span></div>`).join("")}</div>` : "";
    const imgs = (x.images || []).map((s) => `<img src="${esc(s)}" alt="Diagram for ${esc(x.ref)}" loading="lazy">`).join("");
    const ansImgs = (x.answer_images || []).map((s) => `<img src="${esc(s)}" alt="Solution diagram" loading="lazy">`).join("");
    const ans = `<details class="prev-ans"><summary>Show ${SCIENCE ? "sample answer" : "solution"}</summary><div class="ans"><div class="ans-body">${x.kind === "mc" && x.correct ? `<p><b>${x.correct}</b></p>` : ""}${x.kind === "mc" && String(x.answer).replace(/\*/g, "").trim() === x.correct ? "" : md(x.answer)}${ansImgs}</div></div></details>`;
    return `<div class="prev-part"><div class="prev-ref">${esc(x.ref)} <span class="marks">(${x.marks} mark${x.marks === 1 ? "" : "s"})</span></div><div class="q-body">${md(x.question)}${imgs}</div>${opts}${ans}</div>`;
  }

  function groupKey(q) {
    if (S.group === "dotpoint") return q.dotpoints[0];
    if (S.group === "subtopic") return q.subtopic;
    return "all";
  }

  // Filtered questions in display order (topic → group → sort), each with its topic and group key.
  function ordered() {
    const list = sorted(S.data.questions.filter(passes));
    const topics = new Map();
    for (const q of list) {
      const t = S.group === "none" ? "_" : q.topic;
      if (!topics.has(t)) topics.set(t, new Map());
      const g = groupKey(q), gm = topics.get(t);
      if (!gm.has(g)) gm.set(g, []);
      gm.get(g).push(q);
    }
    const tOrder = (id) => (id === "_" ? 0 : S.order[Object.keys(S.dp).find((d) => d.startsWith(id + "."))] ?? 1e9);
    const gOrder = (id) => (S.group === "dotpoint" ? S.order[id] : S.order[Object.keys(S.dp).find((d) => d.startsWith(id + "."))]) ?? 1e9;
    const tKeys = [...topics.keys()].sort((a, b) => (S.sort === "syllabus" || S.group !== "none" ? tOrder(a) - tOrder(b) : 0));
    const out = [];
    for (const t of tKeys) {
      const gm = topics.get(t);
      for (const g of [...gm.keys()].sort((a, b) => gOrder(a) - gOrder(b))) for (const q of gm.get(g)) out.push({ q, t, g });
    }
    return out;
  }
  const perPage = () => (S.perPage > 0 ? S.perPage : Infinity);
  function pageOf(id) { const i = ordered().findIndex((x) => x.q.id === id); return i < 0 ? -1 : Math.floor(i / perPage()); }

  function pagerHtml(total, pages) {
    if (pages <= 1) return "";
    const from = (S.perPage > 0 ? S.page * S.perPage : 0) + 1, to = Math.min(total, (S.page + 1) * perPage());
    const nums = [];
    for (let p = 0; p < pages; p++) {
      if (p === 0 || p === pages - 1 || Math.abs(p - S.page) <= 2) nums.push(p);
      else if (nums[nums.length - 1] !== "…") nums.push("…");
    }
    return `<nav class="pager" aria-label="Pages"><button class="btn" data-page="${S.page - 1}" ${S.page === 0 ? "disabled" : ""}>‹ Prev</button>
      <span class="pages">${nums.map((p) => (p === "…" ? `<span class="soft">…</span>` : `<button class="pg${p === S.page ? " on" : ""}" data-page="${p}" ${p === S.page ? 'aria-current="page"' : ""}>${p + 1}</button>`)).join("")}</span>
      <button class="btn" data-page="${S.page + 1}" ${S.page >= pages - 1 ? "disabled" : ""}>Next ›</button>
      <span class="soft pager-info">Questions ${from}–${to} of ${total}</span></nav>`;
  }

  function render() {
    const all = ordered();
    document.getElementById("count").textContent = `${all.length} question${all.length === 1 ? "" : "s"} · ${all.reduce((a, x) => a + x.q.marks, 0)} marks`;
    const docEl = document.getElementById("questions");
    const contentsEl = document.getElementById("contents");
    if (!all.length) {
      docEl.innerHTML = `<div class="none">No questions match these filters.</div>`;
      contentsEl.innerHTML = ""; return;
    }
    const pages = Math.max(1, Math.ceil(all.length / perPage()));
    S.page = Math.min(Math.max(0, S.page || 0), pages - 1);
    const start = (S.perPage > 0 ? S.page * S.perPage : 0), slice = all.slice(start, start + perPage());
    // contents: every topic, linking to the page where it starts
    let contents = "";
    if (S.group !== "none") {
      const seen = new Map();
      all.forEach((x, i) => { if (!seen.has(x.t)) seen.set(x.t, { i, n: 0 }); seen.get(x.t).n++; });
      for (const [t, v] of seen) contents += `<li><a href="#topic-${t}" data-topic="${t}" data-tpage="${Math.floor(v.i / perPage())}">${nm(S.topic[t].name)}</a> <span class="n">(${v.n})</span></li>`;
    }
    let html = pagerHtml(all.length, pages), lastT = null, lastG = null, lastK = null, open = false;
    const dpHeads = S.group === "subtopic";   // dot-point groups inside each subtopic
    const attrs = (h, t, sb, dp) => `data-h="${h}" data-t="${esc(t)}"${sb ? ` data-s="${esc(sb)}"` : ""}${dp ? ` data-dp="${esc(dp)}"` : ""}`;
    // each run of questions under one dot point is boxed together under its heading
    const dpOf = (x) => (S.group === "dotpoint" ? x.g : dpHeads && S.dp[x.q.dotpoints[0]] ? x.q.dotpoints[0] : null);
    const keyOf = (x) => { const d = dpOf(x); return d ? x.t + "|" + x.g + "|" + d : null; };
    const close = () => { if (open) { html += `</div></section>`; open = false; } };
    slice.forEach((x, k) => {
      const key = keyOf(x);
      if (x.t !== lastT || x.g !== lastG || key !== lastK) close();
      if (x.t !== lastT && x.t !== "_") {
        const tp = S.topic[x.t];
        const cont = all[start + k - 1] && all[start + k - 1].t === x.t;
        html += `<h2 class="topic-h" id="topic-${x.t}" ${attrs("t", x.t)}>${nm(tp.name)}${cont ? ' <span class="soft" style="font-size:14px;font-family:var(--sans);font-weight:400">(continued)</span>' : ""}${S.syl.years.length > 1 ? ` <span style="font-size:14px;font-family:var(--sans);color:var(--muted);font-weight:400">Year ${tp.year}</span>` : ""}</h2>`;
        lastG = null;
      }
      if (x.g !== lastG && S.group === "subtopic") {
        const sb = S.sub[x.g];
        if (!(sb.name === S.topic[x.t].name && S.topic[x.t].subtopics.length === 1)) html += `<h3 class="sub-h" ${attrs("s", x.t, x.g)}>${nm(sb.name)}${sb.inquiry ? `<span class="iq">Inquiry question: ${esc(sb.inquiry)}</span>` : ""}</h3>`;
      }
      if (key && !open) {
        const d = dpOf(x);
        let n = 0; while (slice[k + n] && keyOf(slice[k + n]) === key) n++;
        html += `<section class="dp-group"><h4 class="dp-h" ${attrs("d", x.t, S.group === "dotpoint" ? S.dp[d] && S.dp[d].sub : x.g, d)}><span class="dpid">${esc(d)}</span><span class="dpt">${md(S.dp[d].text, true)}</span><span class="dp-n">${n} question${n === 1 ? "" : "s"}</span></h4><div class="dp-qs">`;
        open = true;
      }
      lastT = x.t; lastG = x.g; lastK = key;
      html += qHtml(x.q, start + k + 1);
    });
    close();
    html += pagerHtml(all.length, pages);
    docEl.innerHTML = html;
    ctxKey = null; ctxSoon();
    contentsEl.innerHTML = S.group === "none" ? "" : `<h2>Contents</h2><ul>${contents}</ul>`;
  }
  /* ---------------- sticky header: picks up each topic / subtopic / dot-point heading as it scrolls up ---------------- */
  let ctxKey = null, ctxQueued = false, H1 = 0, H2 = 0;
  function ctxSoon() { if (!ctxQueued) { ctxQueued = true; requestAnimationFrame(() => { ctxQueued = false; updateCtx(); }); } }
  function ctxContent(h) {
    const tp = S.topic[h.dataset.t], sb = h.dataset.s && S.sub[h.dataset.s], dp = h.dataset.dp, d = dp && S.dp[dp];
    const showSub = sb && !(tp && sb.name === tp.name);
    return `<div class="ctx-row1"><span class="ctx-topic">${nm(tp ? tp.name : "")}</span>${showSub ? `<span class="ctx-sub">${nm(sb.name)}</span>` : ""}</div>
      <div class="ctx-dpw"><div class="ctx-dp">${d ? `<span class="dpid">${esc(dp)}</span><span class="dpt">${md(d.text, true)}</span>` : ""}</div></div>`;
  }
  function updateCtx() {
    const bar = document.getElementById("ctx-bar");
    if (!bar) return;
    const tb = document.querySelector(".topbar");
    const top = Math.max(0, tb && getComputedStyle(tb).position === "sticky" ? tb.getBoundingClientRect().bottom : 0);
    document.getElementById("ctx-wrap").style.top = top + "px";
    const hs = document.querySelectorAll("#questions [data-h]");
    // the current heading: the last one that has reached the bar (topics at its top edge, the rest under its first row)
    let cur = -1;
    for (let i = 0; i < hs.length; i++) {
      const y = hs[i].getBoundingClientRect().top;
      if (y <= (hs[i].dataset.h === "t" ? top : top + H1)) cur = i;
      else if (y > top + H1) break;
    }
    if (cur < 0) { bar.hidden = true; ctxKey = null; return; }
    const h = hs[cur], key = [h.dataset.t, h.dataset.s, h.dataset.dp].join("|");
    if (key !== ctxKey || bar.hidden) {
      ctxKey = key; bar.innerHTML = ctxContent(h); bar.hidden = false;
      H1 = bar.querySelector(".ctx-row1").offsetHeight;
      H2 = bar.querySelector(".ctx-dp").offsetHeight;
    }
    // the next heading pushes the old one out: a new topic pushes the whole bar up, anything else pushes the dot-point row
    const next = hs[cur + 1];
    let shift = 0, h2 = H2;
    if (next) {
      const y = next.getBoundingClientRect().top;
      if (next.dataset.h === "t") shift = Math.min(0, y - (top + H1 + H2));
      else h2 = Math.max(0, Math.min(H2, y - (top + H1)));
    }
    bar.style.transform = shift ? `translateY(${shift}px)` : "";
    const w = bar.querySelector(".ctx-dpw");
    w.style.height = h2 + "px";
    w.firstElementChild.style.transform = h2 < H2 ? `translateY(${h2 - H2}px)` : "";
  }

  function goPage(p, anchor) {
    S.page = p; render();
    const el = anchor && document.getElementById(anchor);
    (el || document.getElementById("questions")).scrollIntoView({ block: "start" });
  }

  function getFilters() {
    return { off: Object.keys(S.dp).filter((d) => !S.sel.has(d)), diff: [...S.diff], kinds: [...S.kinds], papers: [...S.papers],
      sort: S.sort, group: S.group, hideEmpty: S.hideEmpty, search: S.search, strictDp: S.strictDp, onlyY11: S.onlyY11 };
  }
  function saveFilters() { store.set("filters:" + COURSE, getFilters()); }
  function restoreFilters(f) {
    if (!f) f = store.get("filters:" + COURSE, null); if (!f) return;
    S.sel = new Set(Object.keys(S.dp));
    if (typeof f.strictDp === "boolean") S.strictDp = f.strictDp;
    if (typeof f.onlyY11 === "boolean") S.onlyY11 = f.onlyY11;
    if (Array.isArray(f.off)) for (const d of f.off) S.sel.delete(d);
    if (Array.isArray(f.diff)) S.diff = new Set(f.diff);
    if (Array.isArray(f.kinds)) S.kinds = new Set(f.kinds);
    if (Array.isArray(f.papers)) S.papers = new Set(f.papers.filter((id) => S.data.papers[id]));
    if (["syllabus", "diff-asc", "diff-desc", "newest", "marks"].includes(f.sort)) S.sort = f.sort;
    if (["subtopic", "dotpoint", "none"].includes(f.group)) S.group = f.group;
    if (typeof f.hideEmpty === "boolean") S.hideEmpty = f.hideEmpty;
    if (typeof f.search === "string") S.search = f.search;
  }
  // Named filter presets, kept in this browser per course.
  function presetUI() {
    const $ = (id) => document.getElementById(id);
    const host = $("reset").parentElement;
    host.insertAdjacentHTML("beforebegin", `<div id="presets" style="margin-top:14px"><div class="panel-title">Saved filters</div>
      <select id="preset-sel" style="width:100%;margin:6px 0"></select>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn" id="preset-load">Load</button><button class="btn" id="preset-save">Save current…</button><button class="btn" id="preset-del">Delete</button></div></div>`);
    const key = "presets:" + COURSE;
    const fill = (sel) => { const p = store.get(key, {}); $("preset-sel").innerHTML = Object.keys(p).length ? Object.keys(p).map((n) => `<option ${n === sel ? "selected" : ""}>${esc(n)}</option>`).join("") : `<option value="">(none saved yet)</option>`; };
    fill();
    $("preset-save").addEventListener("click", () => {
      const n = (prompt("Name for these filter settings:") || "").trim(); if (!n) return;
      const p = store.get(key, {}); p[n] = getFilters(); store.set(key, p); fill(n);
    });
    $("preset-load").addEventListener("click", () => {
      const f = store.get(key, {})[$("preset-sel").value]; if (!f) return;
      restoreFilters(f);
      $("hide-empty").checked = S.hideEmpty; $("sort").value = S.sort; $("group").value = S.group; $("search").value = S.search;
      $("strict-dp").checked = S.strictDp; store.set("strictDp", S.strictDp);
      if ($("only-y11")) { $("only-y11").checked = S.onlyY11; store.set("onlyY11", S.onlyY11); }
      document.querySelectorAll("[data-diff]").forEach((b) => b.classList.toggle("on", S.diff.has(+b.dataset.diff)));
      document.querySelectorAll("[data-kind]").forEach((b) => b.classList.toggle("on", S.kinds.has(b.dataset.kind)));
      buildPapers(); refresh(true);
    });
    $("preset-del").addEventListener("click", () => {
      const n = $("preset-sel").value; if (!n) return; const p = store.get(key, {}); delete p[n]; store.set(key, p); fill();
    });
  }
  function refresh(tree) { saveFilters(); S.page = 0; if (tree) buildTree(); else syncGroupBoxes(); render(); updateBasket(); updateProgress(); }

  /* ---------------- basket / PDF ---------------- */
  function updateBasket() {
    document.getElementById("basket-n").textContent = S.basket.size;
    store.set("basket:" + COURSE, [...S.basket]);
    const qs = S.data.questions.filter((q) => S.basket.has(q.id));
    const order = [...S.basket];
    qs.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    document.getElementById("basket-list").innerHTML = qs.length
      ? qs.map((q) => `<li>${q.mine ? "Your question" : esc(q._paper.label) + " " + esc(q.ref)} · ${q.marks}m · ${DIFF[q.difficulty]}<button class="linkish" data-unpick="${q.id}">remove</button></li>`).join("")
      : `<li style="list-style:none;margin-left:-22px;color:var(--muted)">Tick “Add to PDF” on any question, or use “Add all shown”.</li>`;
    document.getElementById("basket-marks").textContent = qs.length ? `${qs.length} questions · ${qs.reduce((a, q) => a + q.marks, 0)} marks` : "";
  }
  function buildPdf() {
    const order = [...S.basket];
    let qs = S.data.questions.filter((q) => S.basket.has(q.id));
    const how = document.getElementById("pdf-order").value;
    if (how === "added") qs.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    else if (how === "syllabus") qs.sort((a, b) => a._order - b._order);
    else qs.sort((a, b) => a.difficulty - b.difficulty || a._order - b._order);
    if (!qs.length) { alertBox("Add some questions first."); return; }
    const title = document.getElementById("pdf-title").value || `${COURSE_NAME} — Practice Questions`;
    const ansMode = document.getElementById("pdf-answers").value;
    const space = document.getElementById("pdf-space").value;
    const showSrc = document.getElementById("pdf-src").checked;
    const total = qs.reduce((a, q) => a + q.marks, 0);
    let h = `<h1>${esc(title)}</h1><div class="p-sub">${esc(COURSE_NAME)} · ${qs.length} questions · ${total} marks</div>`;
    qs.forEach((q, i) => {
      const opts = q.kind === "mc" && (q.options || []).some((o) => String(o).trim()) ? `<div class="opts ${q.options.every((o) => o.includes("![") || o.length < 38) ? "short" : ""}">${q.options.map((o, k) => `<div><b>(${"ABCD"[k]})</b><span>${md(o, true)}</span></div>`).join("")}</div>` : "";
      const imgs = (q.images || []).map((s) => `<img src="${esc(s)}">`).join("");
      const ans = `<div class="ans"><div class="ans-label">${ansLabelOf(q)}${q.kind === "mc" && q.correct ? " — " + q.correct : ""}</div><div class="ans-body">${md(q.answer)}${(q.answer_images || []).map((s) => `<img src="${esc(s)}">`).join("")}</div></div>`;
      h += `<div class="pq"><div class="pq-head">Question ${i + 1} <span>(${q.marks} mark${q.marks === 1 ? "" : "s"})</span></div><div class="q-body">${md(q.question)}${imgs}</div>${opts}`
        + (showSrc ? `<div class="src">Source: ${q.mine ? "Your question" : q.source ? esc(q.source) : esc(q._paper.label) + ", " + esc(q.ref)}</div>` : "")
        + (space !== "none" && q.kind === "written" && ansMode !== "inline" ? (document.getElementById("pdf-lines").value === "lined" ? `<div class="work ${space} lined">${"<i></i>".repeat(space === "l" ? 12 : 6)}</div>` : `<div class="work ${space}"></div>`) : "")
        + (ansMode === "inline" ? ans : "") + `</div>`;
    });
    if (ansMode === "end") {
      h += `<div class="key"><h2>Answers</h2>` + qs.map((q, i) => `<div class="pq"><div class="pq-head">Question ${i + 1}</div><div class="ans-body">${q.kind === "mc" && q.correct ? `<p><b>${q.correct}</b></p>` : ""}${q.kind === "mc" && q.answer.replace(/\*/g, "").trim() === q.correct ? "" : md(q.answer)}${(q.answer_images || []).map((s) => `<img src="${esc(s)}">`).join("")}</div></div>`).join("") + `</div>`;
    }
    const root = document.getElementById("print-root");
    root.innerHTML = h;
    document.body.classList.add("printing");
    const prevTitle = document.title; document.title = title;
    const imgs = [...root.querySelectorAll("img")].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })));
    Promise.all(imgs).then(() => setTimeout(() => finishPrint(root, prevTitle), 150));
  }
  function finishPrint(root, prevTitle) {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const close = () => { document.body.classList.remove("printing"); root.innerHTML = ""; document.title = prevTitle; bar.remove(); window.scrollTo(0, 0); };
    const bar = document.createElement("div");
    bar.className = "print-bar";
    bar.innerHTML = `<span>${ios ? "Tap Print, then pinch out on the preview and use Share → Save to Files to get the PDF." : "Print preview"}</span><button type="button" class="pb-print">Print / Save PDF</button><button type="button" class="pb-close">Close</button>`;
    bar.querySelector(".pb-print").onclick = () => window.print();
    bar.querySelector(".pb-close").onclick = close;
    document.body.appendChild(bar);
    window.scrollTo(0, 0);
    if (!ios) { window.addEventListener("afterprint", close, { once: true }); window.print(); }
  }
  function alertBox(msg) { const el = document.getElementById("toast"); el.textContent = msg; el.style.display = "block"; setTimeout(() => (el.style.display = "none"), 2500); }

  function rerenderQ(id) {
    const q = S.data.questions.find((x) => x.id === id), el = document.getElementById(id);
    const num = el.querySelector(".q-title").firstChild.textContent.replace(/\D/g, "");
    el.outerHTML = qHtml(q, +num);
  }

  /* ---------------- done / flag / admin ---------------- */
  async function toggleDone(id) {
    if (!A.user) { alertBox("Sign in to tick off questions you've done."); A.signIn && A.signIn(); return; }
    const on = !isDone(id);
    try { await A.setDone(id, on); } catch (e) { alertBox("Couldn't save — " + e.message); return; }
    if (S.show !== "all") render(); else rerenderQ(id);
    updateProgress();
  }
  async function toggleSaved(id) {
    if (!A.user) { alertBox("Sign in to save questions to your question bank."); A.signIn && A.signIn(); return; }
    const on = !isSaved(id);
    try { await A.setSaved(id, COURSE, on); } catch (e) { alertBox("Couldn't save — " + e.message); return; }
    if (S.savedOnly && !on) render(); else rerenderQ(id);
    updateProgress();
    alertBox(on ? "Saved — see it under ★ Saved at the top." : "Removed from your saved questions.");
  }
  function updateProgress() {
    const box = document.getElementById("progress-panel");
    if (!box) return;
    box.hidden = !A.enabled;
    const cnt = document.getElementById("done-count");
    const sw = document.getElementById("show-wrap"); if (sw) sw.hidden = !A.user;
    const nSaved = A.user ? S.data.questions.filter((q) => isSaved(q.id)).length : 0;
    const svw = document.getElementById("saved-wrap"); if (svw) svw.hidden = !A.user;
    const svn = document.getElementById("saved-n"); if (svn) svn.textContent = nSaved ? `(${nSaved})` : "";
    const ads = document.getElementById("add-saved");
    if (ads) { ads.hidden = !nSaved; ads.textContent = `★ Add my saved questions (${nSaved})`; }
    if (!A.user) { cnt.innerHTML = `<button class="linkish" id="progress-signin">Sign in</button> to tick off questions you've done and save questions to your own bank.`; return; }
    const pool = S.data.questions.filter(passesForProgress), n = pool.filter((q) => isDone(q.id)).length;
    const pct = pool.length ? Math.round((100 * n) / pool.length) : 0;
    const filtered = pool.length !== S.data.questions.length;
    cnt.innerHTML = `<div class="prog-line"><span>${n} of ${pool.length} ${filtered ? "shown " : ""}questions done</span><b>${pct}%</b></div>
      <div class="prog-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Questions completed"><i style="width:${pool.length ? (100 * n) / pool.length : 0}%"></i></div>`;
  }
  function openFlag(id) {
    if (!A.user) { alertBox("Sign in to report a problem."); A.signIn && A.signIn(); return; }
    const q = S.data.questions.find((x) => x.id === id);
    let m = document.getElementById("flag-modal");
    if (!m) {
      m = document.createElement("div"); m.id = "flag-modal"; m.className = "modal";
      m.innerHTML = `<div class="modal-card" role="dialog" aria-labelledby="flag-h"><h3 id="flag-h">⚠ Report a problem</h3><p class="soft" id="flag-q"></p>
        <label class="lab" for="flag-reason">What's wrong?</label>
        <select id="flag-reason"><option>Wrong answer or solution</option><option>Typo, or maths not displaying</option><option>Missing or wrong diagram</option><option>Wrong dot point or topic</option><option>Wrong difficulty</option><option>Duplicate question</option><option>Spam or inappropriate</option><option>Other</option></select>
        <label class="lab" for="flag-note">Details <span class="soft">(optional)</span></label><textarea id="flag-note" rows="3" maxlength="1000" placeholder="e.g. the answer should be 3/4, not 4/3"></textarea>
        <div class="row" style="margin-top:12px"><span style="flex:1"></span><button class="btn" data-fclose>Cancel</button><button class="btn primary" id="flag-send">Send</button></div></div>`;
      document.body.appendChild(m);
      m.addEventListener("click", (e) => { if (e.target === m || e.target.closest("[data-fclose]")) m.hidden = true; });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape") m.hidden = true; });
    }
    m.querySelector("#flag-q").textContent = (q.source ? q.source : q._paper.label + ", " + q.ref);
    m.querySelector("#flag-note").value = "";
    m.querySelector("#flag-send").onclick = async () => {
      try { await A.flag({ id: q.id, course: COURSE, label: q.source ? q.source : q._paper.label + ", " + q.ref }, m.querySelector("#flag-reason").value, m.querySelector("#flag-note").value); }
      catch (e) { alertBox("Couldn't send — " + e.message); return; }
      m.hidden = true; rerenderQ(q.id); alertBox("Thanks — sent to the site admin to review.");
    };
    m.hidden = false; m.querySelector("#flag-reason").focus();
  }
  async function deleteQ(id) {
    const q = S.data.questions.find((x) => x.id === id);
    if (!q || !confirm(`Delete this question from the site?\n\n${q.source || q._paper.label + ", " + q.ref}`)) return;
    try { if (q.live) await A.deleteSubmission(q.fsid); else await A.deleteQuestion(q.id, COURSE); }
    catch (e) { alertBox("Couldn't delete — " + e.message); return; }
    S.data.questions = S.data.questions.filter((x) => x.id !== id);
    render(); updateBasket(); alertBox(A.isAdmin && !q.live ? "Deleted. Undo it from the Admin page (Edited questions)." : "Deleted.");
  }

  /* ---------------- events ---------------- */
  function bind() {
    const $ = (id) => document.getElementById(id);
    $("search").addEventListener("input", (e) => { S.search = e.target.value.trim().toLowerCase(); clearTimeout(bind.t); bind.t = setTimeout(() => refresh(true), 200); });
    document.querySelectorAll("[data-diff]").forEach((b) => b.addEventListener("click", () => {
      const d = +b.dataset.diff; S.diff.has(d) ? S.diff.delete(d) : S.diff.add(d); b.classList.toggle("on", S.diff.has(d)); refresh(true);
    }));
    document.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.kind; S.kinds.has(k) ? S.kinds.delete(k) : S.kinds.add(k); b.classList.toggle("on", S.kinds.has(k)); refresh(true);
    }));
    $("sort").addEventListener("change", (e) => { S.sort = e.target.value; refresh(); });
    $("group").addEventListener("change", (e) => { S.group = e.target.value; refresh(); });
    $("answers").checked = S.showAnswers;
    $("answers").addEventListener("change", (e) => { S.showAnswers = e.target.checked; store.set("showAnswers", S.showAnswers); refresh(); });
    $("hide-empty").checked = S.hideEmpty; $("sort").value = S.sort; $("group").value = S.group; $("search").value = S.search;
    document.querySelectorAll("[data-diff]").forEach((b) => b.classList.toggle("on", S.diff.has(+b.dataset.diff)));
    document.querySelectorAll("[data-kind]").forEach((b) => b.classList.toggle("on", S.kinds.has(b.dataset.kind)));
    $("hide-empty").addEventListener("change", (e) => { S.hideEmpty = e.target.checked; saveFilters(); buildTree(); });
    if ($("only-y11")) {
      $("only-y11").checked = S.onlyY11;
      $("only-y11").addEventListener("change", (e) => { S.onlyY11 = e.target.checked; store.set("onlyY11", S.onlyY11); refresh(false); });
    }
    $("strict-dp").checked = S.strictDp;
    $("strict-dp").addEventListener("change", (e) => { S.strictDp = e.target.checked; store.set("strictDp", S.strictDp); refresh(true); });
    $("clear-topics").addEventListener("click", () => { S.sel.clear(); refresh(true); });
    if ($("all-topics")) $("all-topics").addEventListener("click", () => { S.sel = new Set(Object.keys(S.dp)); refresh(true); });
    $("reset").addEventListener("click", () => {
      S.onlyY11 = false; store.set("onlyY11", false); if ($("only-y11")) $("only-y11").checked = false; S.sel = new Set(Object.keys(S.dp)); S.papers.clear(); S.diff = new Set([1, 2, 3, 4, 5]); S.kinds = new Set(["mc", "written"]); S.search = ""; $("search").value = "";
      document.querySelectorAll("[data-diff],[data-kind]").forEach((b) => b.classList.add("on")); buildPapers(); refresh(true);
    });
    $("tree").addEventListener("change", (e) => {
      const t = e.target;
      if (t.dataset.dp) { t.checked ? S.sel.add(t.dataset.dp) : S.sel.delete(t.dataset.dp); refresh(false); }
      else if (t.dataset.group) { for (const id of dpsUnder(t.dataset.group)) t.checked ? S.sel.add(id) : S.sel.delete(id); refresh(true); }
    });
    $("tree").addEventListener("click", (e) => { if (e.target.matches("summary input")) e.stopPropagation(); }, true);
    $("papers").addEventListener("change", (e) => {
      const g = e.target.dataset.paperGroup;
      if (g) { for (const id of e.target.dataset.ids.split(",")) e.target.checked ? S.papers.delete(id) : S.papers.add(id); refresh(true); return; }
      const id = e.target.dataset.paper; if (!id) return; e.target.checked ? S.papers.delete(id) : S.papers.add(id); refresh(true);
    });
    $("questions").addEventListener("click", (e) => {
      const pv = e.target.closest("[data-prev]");
      if (pv) { const id = pv.dataset.prev; S.prevOpen.has(id) ? S.prevOpen.delete(id) : S.prevOpen.add(id); rerenderQ(id); return; }
      const pb = e.target.closest("[data-png]");
      if (pb) { pngAction(pb); return; }
      const a = e.target.closest("[data-ans]");
      if (a) { const id = a.dataset.ans; S.opened.has(id) ? S.opened.delete(id) : S.opened.add(id); rerenderQ(id); return; }
      const dn = e.target.closest("[data-done]");
      if (dn) { toggleDone(dn.dataset.done); return; }
      const sv = e.target.closest("[data-save]");
      if (sv) { toggleSaved(sv.dataset.save); return; }
      const fl = e.target.closest("[data-flag]");
      if (fl) { openFlag(fl.dataset.flag); return; }
      const del = e.target.closest("[data-qdel]");
      if (del) { deleteQ(del.dataset.qdel); return; }
    });
    $("questions").addEventListener("change", (e) => { const id = e.target.dataset.pick; if (!id) return; e.target.checked ? S.basket.add(id) : S.basket.delete(id); updateBasket(); });
    $("add-all").addEventListener("click", () => { const l = sorted(S.data.questions.filter(passes)); l.forEach((q) => S.basket.add(q.id)); render(); updateBasket(); alertBox(`Added ${l.length} questions to the PDF.`); });
    const drawer = $("drawer"), scrim = $("scrim"), side = $("sidebar");
    // while a panel is open, the page behind it doesn't scroll
    const close = () => { drawer.classList.remove("show"); side.classList.remove("show"); scrim.classList.remove("show"); document.documentElement.classList.remove("panel-open"); };
    const openPanel = (el) => { el.classList.add("show"); scrim.classList.add("show"); document.documentElement.classList.add("panel-open"); el.scrollTop = 0; };
    $("basket-open").addEventListener("click", () => openPanel(drawer));
    $("filters-open").addEventListener("click", () => openPanel(side));
    scrim.addEventListener("click", close); $("drawer-close").addEventListener("click", close);
    $("basket-list").addEventListener("click", (e) => { const id = e.target.dataset.unpick; if (id) { S.basket.delete(id); render(); updateBasket(); } });
    $("basket-clear").addEventListener("click", () => { S.basket.clear(); render(); updateBasket(); });
    $("make-pdf").addEventListener("click", () => { close(); buildPdf(); });
    const pp0 = $("per-page");
    if (pp0) { pp0.value = String(S.perPage); pp0.addEventListener("change", (e) => { S.perPage = +e.target.value; store.set("perPage", S.perPage); refresh(); }); }
    $("questions").addEventListener("click", (e) => { const b = e.target.closest("[data-page]"); if (b && !b.disabled) goPage(+b.dataset.page); });
    $("contents").addEventListener("click", (e) => {
      const a = e.target.closest("[data-tpage]"); if (!a) return;
      e.preventDefault(); goPage(+a.dataset.tpage, "topic-" + a.dataset.topic);
    });
    const so = $("saved-only");
    if (so) so.addEventListener("change", (e) => { S.savedOnly = e.target.checked; refresh(true); });
    const ads = $("add-saved");
    if (ads) ads.addEventListener("click", () => {
      const l = sorted(S.data.questions.filter((q) => isSaved(q.id)));
      l.forEach((q) => S.basket.add(q.id)); render(); updateBasket(); alertBox(`Added ${l.length} saved question${l.length === 1 ? "" : "s"} to the PDF.`);
    });
    const sd = $("show-done");
    if (sd) {
      const mark = () => sd.querySelectorAll("[data-show]").forEach((b) => b.classList.toggle("on", b.dataset.show === S.show));
      mark();
      sd.addEventListener("click", (e) => { const b = e.target.closest("[data-show]"); if (!b) return; S.show = b.dataset.show; store.set("showDone", S.show); mark(); refresh(true); });
    }
    window.addEventListener("scroll", ctxSoon, { passive: true });
    window.addEventListener("resize", ctxSoon);
    const pp = $("progress-panel");
    if (pp) pp.addEventListener("click", (e) => { if (e.target.id === "progress-signin") A.signIn && A.signIn(); });
    // signing in/out after the page has loaded
    document.addEventListener("hscauth", () => { updateProgress(); render(); });
  }

  // Links from the statistics / saved pages: ?dp=<dot point> shows just that dot point; #<question id> must not be
  // hidden by remembered filters. Neither overwrites the remembered filters unless the user then changes one.
  function applyLink(h) {
    const dp = new URLSearchParams(location.search).get("dp");
    const q = h && S.data.questions.find((x) => x.id === h);
    const only = dp && S.dp[dp] ? dp : null;
    if (!only && !(q && !passes(q))) return;
    S.diff = new Set([1, 2, 3, 4, 5]); S.kinds = new Set(["mc", "written"]); S.papers.clear(); S.search = "";
    S.show = "all"; S.savedOnly = false; S.strictDp = false;
    S.sel = new Set(only ? [only] : Object.keys(S.dp));
    const match = only ? S.data.questions.filter((x) => x.dotpoints.includes(only)) : [q];
    S.onlyY11 = S.syl.years.length > 1 && match.length > 0 && match.every((x) => x.dotpoints.every((d) => d.startsWith("11.")));
  }

  /* ---------------- boot ---------------- */
  document.addEventListener("DOMContentLoaded", async () => {
    try { await load(); } catch (e) { document.getElementById("questions").innerHTML = `<div class="none">Could not load questions (${esc(e.message)}).</div>`; return; }
    document.getElementById("generated").textContent = S.data.generated ? `Last updated ${S.data.generated}.` : "";
    const ps = Object.values(S.data.papers);
    document.getElementById("sources").textContent = ps.length
      ? `${S.data.questions.length} questions from ${ps.length} paper${ps.length === 1 ? "" : "s"}, tagged to the ${S.syl.syllabus} ${COURSE_NAME} syllabus. Content outside that syllabus has been removed.`
      : "No papers indexed yet — new trial papers are added daily.";
    restoreFilters();
    const h = decodeURIComponent(location.hash.slice(1));
    applyLink(h);
    buildPapers(); buildTree(); bind(); presetUI(); render(); updateBasket(); updateProgress();
    if (h && !document.getElementById(h)) { const p = pageOf(h); if (p > 0) { S.page = p; render(); } }
    if (h && document.getElementById(h)) setTimeout(() => document.getElementById(h).scrollIntoView({ block: "start" }), 50);
  });
})();
