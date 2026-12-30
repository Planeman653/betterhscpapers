/* Switchable design. "new" adds class ui2 to <html> (styles: redesign.css) and builds a sidebar and phone tab bar
   around the existing page, so every feature runs the same code in both designs. */
(function () {
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const q = new URLSearchParams(location.search).get("ui");
  if (q === "new" || q === "old") set("bhsc-ui", q);
  const isNew = (q || get("bhsc-ui")) === "new";
  if (isNew) document.documentElement.classList.add("ui2");
  const switchTo = (v) => { set("bhsc-ui", v); const u = new URL(location.href); u.searchParams.delete("ui"); if (get("bhsc-ui") !== v) u.searchParams.set("ui", v); location.replace(u); if (u.href === location.href) location.reload(); };
  const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; };

  const SUBJECTS = [["standard2", "Standard 2"], ["advanced", "Advanced"], ["extension1", "Extension 1"], ["extension2", "Extension 2"], ["physics", "Physics"], ["chemistry", "Chemistry"], ["biology", "Biology"]];
  const page = location.pathname.split("/").pop().replace(/\.html$/, "") || "index";
  const link = (p, label) => `<a href="${p}.html"${page === p ? ' class="on" aria-current="page"' : ""}>${label}</a>`;

  function popup() {
    if (get("bhsc-ui-popup")) return;
    const p = el(`<aside class="ui-pop" role="dialog" aria-labelledby="ui-pop-h"><h3 id="ui-pop-h">Try the new design</h3>
      <p>A new look with a sidebar. Everything works the same, and you can switch back any time.</p>
      <div><button type="button" class="ui-try">Try it</button><button type="button" class="ui-no">Not now</button></div></aside>`);
    p.querySelector(".ui-try").onclick = () => { set("bhsc-ui-popup", "1"); switchTo("new"); };
    p.querySelector(".ui-no").onclick = () => { set("bhsc-ui-popup", "1"); p.remove(); };
    document.body.appendChild(p);
  }

  // old design: a permanent switch in the top menu bar
  function topSwitch() {
    const top = document.querySelector(".topbar-inner");
    if (!top) return;
    const b = el(`<button type="button" class="ui-top" aria-label="Try the new design"><span>Try the </span>new design</button>`);
    b.onclick = () => { set("bhsc-ui-popup", "1"); switchTo("new"); };
    top.appendChild(b);
  }

  function shell() {
    const logo = `<a class="rail-brand" href="index.html"><img src="assets/logo.svg" alt="" width="24" height="24">Better <b>HSC</b> Papers</a>`;
    const subjects = SUBJECTS.map((s) => link(s[0], s[1])).join("");
    const add = link("submit", "+ Question") + link("upload", "⬆ Paper");
    const old = `<button type="button" class="ui-old">Back to old design</button>`;
    const rail = el(`<nav class="rail" aria-label="Main">${logo}<div class="rail-links">${link("index", "Home")}${link("statistics", "Statistics")}<hr>${subjects}<hr>${add}${old}</div><div id="rail-acct"></div></nav>`);
    const bar = el(`<nav class="tabbar" aria-label="Main">${link("index", "Home")}<button type="button" data-sheet="subjects"${SUBJECTS.some((s) => s[0] === page) ? ' class="on"' : ""}>Subjects</button>${link("saved", "Saved")}${link("statistics", "Stats")}<button type="button" data-sheet="me">Me</button></nav>`);
    const sheets = el(`<div class="nav-sheets"><div class="nav-scrim" hidden></div><div class="nav-sheet" id="sheet-subjects" hidden>${subjects}<hr>${add}</div><div class="nav-sheet" id="sheet-me" hidden><div id="me-acct"></div><hr>${old}</div></div>`);
    document.body.prepend(rail);
    document.body.append(bar, sheets);
    const scrim = sheets.querySelector(".nav-scrim");
    const close = () => { scrim.hidden = true; sheets.querySelectorAll(".nav-sheet").forEach((s) => (s.hidden = true)); };
    scrim.onclick = close;
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    bar.querySelectorAll("[data-sheet]").forEach((b) => (b.onclick = () => {
      const s = document.getElementById("sheet-" + b.dataset.sheet), was = !s.hidden;
      close(); s.hidden = was; scrim.hidden = was;
    }));
    document.querySelectorAll(".ui-old").forEach((b) => (b.onclick = () => switchTo("old")));

    // the account chip (drawn by auth.js into the top bar) lives at the bottom of the sidebar, or in "Me" on phones
    const wide = matchMedia("(min-width: 901px)");
    const place = () => { const a = document.getElementById("acct"), to = document.getElementById(wide.matches ? "rail-acct" : "me-acct"); if (a && a.parentNode !== to) to.appendChild(a); };
    wide.addEventListener("change", () => { close(); place(); });
    const top = document.querySelector(".topbar-inner");
    if (top) new MutationObserver(place).observe(top, { childList: true });
    place();
  }

  function filters() {
    document.querySelectorAll("[data-diff]").forEach((b) => {
      const n = b.dataset.diff, name = b.textContent.replace(/^\d\s*/, "");
      b.title = name; b.setAttribute("aria-label", `${n} ${name}`); b.setAttribute("role", "checkbox");
      b.innerHTML = `<span>${n}${n === "1" || n === "5" ? ` <i>${name}</i>` : ""}</span>`;
    });
    const boxes = document.querySelectorAll("[data-diff]");
    const sync = () => boxes.forEach((b) => b.setAttribute("aria-checked", b.classList.contains("on")));
    boxes.forEach((b) => new MutationObserver(sync).observe(b, { attributes: true, attributeFilter: ["class"] }));
    sync();
    for (const [id, label] of [["sort", "Sort by:"], ["group", "Group by:"]]) {
      const s = document.getElementById(id);
      if (!s) continue;
      const row = el(`<label class="lab-inline" for="${id}">${label}</label>`);
      s.parentNode.insertBefore(row, s); row.appendChild(s);
    }
    const g = document.getElementById("group");
    if (g) for (const o of g.options) o.textContent = o.textContent.replace(/^Group by (.)/, (m, c) => c.toUpperCase());
  }

  // home: count the question totals up once they load
  function countUp() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.querySelectorAll(".landing [data-n]").forEach((n) => {
      const run = () => {
        const end = +n.textContent;
        if (!end) return false;
        const t0 = performance.now();
        const step = (t) => { const k = Math.min(1, (t - t0) / 700); n.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); else n.textContent = end; };
        requestAnimationFrame(step);
        return true;
      };
      if (!run()) { const o = new MutationObserver(() => { if (+n.textContent) { o.disconnect(); run(); } }); o.observe(n, { childList: true }); }
    });
  }

  // statistics: draw a ring around each "x of y" tile
  function rings() {
    const main = document.querySelector(".stats-page");
    if (!main) return;
    const draw = () => main.querySelectorAll(".tile:not(.ringed)").forEach((t) => {
      const b = t.querySelector("b"), span = t.querySelector("span");
      const v = parseFloat(b.textContent), of = /of (\d+)/.exec(span.textContent);
      if (!of || !+of[1]) return;
      t.classList.add("ringed");
      const p = Math.min(100, (100 * v) / +of[1]);
      const ring = el(`<div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="v" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${p} 100" transform="rotate(-90 60 60)"${p ? "" : ' style="display:none"'}/></svg></div>`);
      t.insertBefore(ring, b); ring.appendChild(b);
    });
    new MutationObserver(draw).observe(main, { childList: true, subtree: true });
    draw();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!isNew) { topSwitch(); return popup(); }
    shell(); filters(); countUp(); rings();
  });
})();
