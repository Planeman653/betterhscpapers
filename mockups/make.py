#!/usr/bin/env python3
"""Static redesign mockups (Phase 1). Real counts and questions; statistics progress is made-up sample data."""
import json, os, html, re
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(H)
load = lambda p: json.load(open(os.path.join(R, p)))
stats, left = load("data/build/stats.json")["courses"], load("data/remaining.json")
bank = {q["id"]: q for q in load("data/build/advanced.json")["questions"]}
QS = [bank["adv-2023-ascham-" + i] for i in ("004", "039", "038")]
TOPICS = [t["name"] for y in load("data/syllabus/advanced.json")["years"] if y["year"] == 12 for t in y["topics"]]
COURSES = [("standard2", "Standard 2"), ("advanced", "Advanced"), ("extension1", "Extension 1"), ("extension2", "Extension 2"),
           ("physics", "Physics"), ("chemistry", "Chemistry"), ("biology", "Biology")]
TOTAL = sum(c["questions"] for c in stats.values()); PAPERS = sum(c["papers"] for c in stats.values())
DIFF = ["", "Easy", "Moderate", "Medium", "Hard", "Very hard"]
n = lambda c: f'{stats[c]["questions"]:,}'
DONE = [62, 41, 77, 55, 68, 24, 39, 18]                      # sample % per topic
PCT = [(t, DONE[i % len(DONE)]) for i, t in enumerate(TOPICS)]
BYD = [("Easy", 72), ("Moderate", 58), ("Medium", 41), ("Hard", 22), ("Very hard", 9)]
WEEKS = [13, 18, 27, 14, 24, 19, 31, 12]
TILES = [("412", "questions done"), ("861", "marks done"), ("107", "dot points started"), ("193", "not started")]

def text(s):  # keep $maths$ for KaTeX, escape the rest
    return html.escape(s.replace("\\$", "&#36;"), quote=False).replace("&amp;#36;", "\\$")
img = lambda q: "".join(f'<img src="../../{p}" alt="Diagram">' for p in q["images"])
def opts(q):
    if q["kind"] != "mc": return ""
    return '<div class="opts">' + "".join(f'<div class="opt"><b>{"ABCD"[i]}</b><span>{text(o)}</span></div>' for i, o in enumerate(q["options"])) + "</div>"
dots = lambda d: '<span class="dots" title="' + DIFF[d] + '">' + "".join(f'<i class="{"f" if i < d else ""}"></i>' for i in range(5)) + "</span>"

BASE = """
@font-face{font-family:Inter;font-weight:400;src:url(../fonts/inter-latin-400-normal.woff2)}@font-face{font-family:Inter;font-weight:500;src:url(../fonts/inter-latin-500-normal.woff2)}
@font-face{font-family:Inter;font-weight:600;src:url(../fonts/inter-latin-600-normal.woff2)}@font-face{font-family:Inter;font-weight:700;src:url(../fonts/inter-latin-700-normal.woff2)}
@font-face{font-family:News;font-weight:400;src:url(../fonts/newsreader-latin-400-normal.woff2)}@font-face{font-family:News;font-weight:600;src:url(../fonts/newsreader-latin-600-normal.woff2)}
@font-face{font-family:News;font-style:italic;src:url(../fonts/newsreader-latin-400-italic.woff2)}
@font-face{font-family:Grotesk;font-weight:400;src:url(../fonts/space-grotesk-latin-400-normal.woff2)}@font-face{font-family:Grotesk;font-weight:500;src:url(../fonts/space-grotesk-latin-500-normal.woff2)}
@font-face{font-family:Grotesk;font-weight:700;src:url(../fonts/space-grotesk-latin-700-normal.woff2)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 var(--sans)}a{color:inherit;text-decoration:none}
h1,h2,h3{margin:0;line-height:1.15}button,select,input{font:inherit;color:inherit;background:none}
a:focus-visible,button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.q img{display:block;max-width:100%;max-height:220px;margin:14px 0}.katex{font-size:1.04em}
.dots{display:inline-flex;gap:3px}.dots i{width:6px;height:6px;border-radius:9px;background:var(--line)}.dots i.f{background:var(--accent)}
.opts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}.opt{display:flex;gap:12px;align-items:center;padding:8px 12px;border:1px solid var(--line);border-radius:var(--r)}
.m{display:none}
@media(max-width:760px){.opts{grid-template-columns:1fr}.d{display:none!important}.m{display:flex}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
"""

def page(name, css, body):
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{name}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css"><script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js" onload="renderMathInElement(document.body,{{delimiters:[{{left:'$',right:'$',display:false}}]}})"></script>
<style>{BASE}{css}</style></head><body>{body}</body></html>"""

# ------------------------------------------------------------ A: clean and minimal
A_CSS = """
:root{--bg:#fff;--ink:#111318;--mut:#5c616b;--line:#e8e9ec;--accent:#3346d3;--soft:#f6f7f9;--r:8px;--sans:Inter,sans-serif}
.bar{border-bottom:1px solid var(--line)}.bar .in{max-width:1120px;margin:0 auto;padding:0 24px;height:60px;display:flex;align-items:center;gap:28px}
.brand{font-weight:600;letter-spacing:-.01em;white-space:nowrap}.nav{display:flex;gap:22px;color:var(--mut);font-size:13.5px;height:100%;flex:1}
.nav a,.strip a{display:flex;align-items:center;border-bottom:2px solid transparent;white-space:nowrap}.on{color:var(--ink);border-color:var(--accent)!important;font-weight:500}
.btn{border:1px solid var(--line);border-radius:var(--r);padding:6px 12px;font-size:13px;white-space:nowrap}.btn.p{background:var(--accent);border-color:var(--accent);color:#fff}
.strip{display:none;overflow:hidden;gap:20px;padding:0 20px;height:44px;border-bottom:1px solid var(--line);color:var(--mut);font-size:13.5px}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}.hero{padding:96px 0 64px;max-width:700px}.hero h1{font-size:52px;letter-spacing:-.035em;font-weight:600}.hero p{color:var(--mut);font-size:18px;margin:20px 0 28px}
.hrow{display:grid;grid-template-columns:2fr 1fr 1fr 24px;padding:22px 0;border-top:1px solid var(--line);align-items:baseline}.hrow b{font-weight:500;font-size:20px;letter-spacing:-.015em}.hrow span{color:var(--mut);font-size:14px}
.label{font-size:12.5px;color:var(--mut);margin:0 0 10px}
.cols{display:grid;grid-template-columns:220px minmax(0,1fr);gap:64px;padding-top:40px}.side h4{font-size:12.5px;font-weight:500;color:var(--mut);margin:26px 0 8px}.side p{margin:4px 0;font-size:14px;display:flex;justify-content:space-between;gap:8px}
.q{padding:30px 0;border-top:1px solid var(--line)}.qh{display:flex;gap:14px;align-items:center;font-size:13px;color:var(--mut);margin-bottom:8px;flex-wrap:wrap}.qh b{color:var(--ink);font-weight:600}.grow{flex:1}
.qf{display:flex;gap:18px;margin-top:14px;font-size:13px;color:var(--accent);font-weight:500}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);border-block:1px solid var(--line);margin:28px 0 44px}.tiles div{padding:22px 0}.tiles b{display:block;font-size:40px;font-weight:600;letter-spacing:-.03em}.tiles span{color:var(--mut);font-size:13px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:56px}.row{display:grid;grid-template-columns:minmax(0,1.4fr) 1fr 40px;gap:14px;align-items:center;padding:11px 0;border-top:1px solid var(--line);font-size:14px}
.tr{height:4px;background:var(--soft);border-radius:4px}.tr i{display:block;height:100%;background:var(--accent);border-radius:4px}
h1.t{font-size:34px;letter-spacing:-.025em;font-weight:600}
@media(max-width:760px){.bar .in{padding:0 20px;gap:10px}.brand{flex:1}.strip{display:flex}.wrap{padding:0 20px}.hero{padding:48px 0 32px}.hero h1{font-size:34px}
.hrow{grid-template-columns:1fr auto 16px}.hrow .d{display:none}.cols,.two{grid-template-columns:minmax(0,1fr);gap:24px}.cols{padding-top:24px}.tiles{grid-template-columns:1fr 1fr}}
"""
def a_bar(on):
    nav = "".join(f'<a class="{"on" if c == on else ""}">{s}</a>' for c, s in COURSES)
    strip = sorted(COURSES, key=lambda x: x[0] != on) if on else COURSES
    return (f'<div class="bar"><div class="in"><span class="brand">Better HSC Papers</span><nav class="nav d">{nav}</nav>'
            f'<a class="btn d">★ Saved</a><a class="btn d">V ▾</a><a class="btn m">Menu</a></div></div>'
            f'<nav class="strip">' + "".join(f'<a class="{"on" if c == on else ""}">{s}</a>' for c, s in strip) + "</nav>")
def a_home():
    rows = "".join(f'<a class="hrow"><b>{s}</b><span>{n(c)} questions</span><span class="d">{stats[c]["papers"]} papers</span><span>→</span></a>' for c, s in COURSES)
    return a_bar(None) + f'<main class="wrap"><section class="hero"><h1>Every HSC trial question, sorted by dot point.</h1><p>{TOTAL:,} typed questions with worked solutions. Filter, practise and print your own paper.</p><a class="btn p">Start practising</a> <a class="btn">My statistics</a></section><p class="label">Subjects</p>{rows}</main>'
def a_course():
    side = '<aside class="side d"><h4>Difficulty</h4>' + "".join(f"<p><span>{d}</span>{dots(i)}</p>" for i, d in enumerate(DIFF) if d) + '<h4>Topics</h4>' + "".join(f"<p><span>{t}</span></p>" for t in TOPICS) + "</aside>"
    qs = "".join(f'<article class="q"><div class="qh"><b>{i}</b><span>{q["marks"]} mark{"s" if q["marks"]>1 else ""}</span>{dots(q["difficulty"])}<span class="grow"></span><span>Ascham 2023 · {q["ref"]}</span></div><div>{text(q["question"])}</div>{img(q)}{opts(q)}<div class="qf"><a>Show solution</a><a>Mark done</a><a>Save</a><a>Add to PDF</a></div></article>' for i, q in enumerate(QS, 1))
    return a_bar("advanced") + f'<main class="wrap cols">{side}<div><h1 class="t">Mathematics Advanced</h1><p class="label" style="margin:8px 0 18px">{n("advanced")} questions · syllabus order</p><p style="display:flex;gap:8px;margin:0 0 20px"><a class="btn m">Filters</a><a class="btn p">PDF builder (0)</a></p>{qs}</div></main>'
def a_stats():
    tiles = "".join(f"<div><b>{v}</b><span>{l}</span></div>" for v, l in TILES)
    row = lambda l: "".join(f'<div class="row"><span>{t}</span><span class="tr"><i style="width:{p}%;display:block"></i></span><span>{p}%</span></div>' for t, p in l)
    return a_bar(None) + f'<main class="wrap" style="padding-top:44px"><h1 class="t">Statistics</h1><p class="label" style="margin-top:8px">Mathematics Advanced · sample data</p><div class="tiles">{tiles}</div><div class="two"><section><p class="label">Topics</p>{row(PCT)}</section><section><p class="label">Difficulty</p>{row(BYD)}<p style="margin-top:24px"><a class="btn">Export .xlsx</a></p></section></div></main>'

# ------------------------------------------------------------ B: editorial and academic
B_CSS = """
:root{--bg:#f6f1e7;--paper:#fffcf5;--ink:#221d17;--mut:#665c4f;--line:#d9cfbd;--accent:#7a2e22;--r:2px;--sans:News,Georgia,serif}
body{font-size:17.5px}.mast{text-align:center;padding:22px 24px 0}.mast .brand{font-size:30px;font-weight:600;letter-spacing:.01em}.mast em{display:block;color:var(--mut);font-size:15px}
.toc{display:flex;justify-content:center;gap:30px;margin:14px auto 0;max-width:1100px;border-top:3px double var(--line);border-bottom:1px solid var(--line);padding:9px 0;font-variant:small-caps;letter-spacing:.06em;font-size:17px}
.toc .on{color:var(--accent);border-bottom:2px solid var(--accent)}
.mbar{justify-content:space-between;align-items:center;padding:14px 20px;border-bottom:3px double var(--line)}.mbar b{font-size:21px}.mbar a{font-variant:small-caps;border:1px solid var(--line);padding:2px 12px}
.wrap{max-width:1100px;margin:0 auto;padding:44px 24px}.lede{display:grid;grid-template-columns:1.25fr 1fr;gap:56px;align-items:start}.lede h1{font-size:54px;font-weight:400;letter-spacing:-.015em}.lede p{font-size:20px;color:var(--mut)}
.sheet{background:var(--paper);border:1px solid var(--line);box-shadow:0 1px 2px #0000000d,0 18px 40px -28px #5a3a1a66;padding:34px 40px}
h3.sc{font-variant:small-caps;letter-spacing:.08em;font-weight:600;font-size:18px;color:var(--accent);margin-bottom:10px}
.ent{display:flex;align-items:baseline;gap:10px;padding:9px 0;font-size:21px}.ent i{font-style:normal;color:var(--accent);width:34px}.ent .lead{flex:1;border-bottom:2px dotted var(--line)}.ent small{color:var(--mut);font-size:16px}
.head{text-align:center;margin-bottom:26px}.head h1{font-size:40px;font-weight:400}.head p{margin:6px 0;color:var(--mut);font-style:italic}
.tools{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-bottom:28px}.tools a{border:1px solid var(--line);background:var(--paper);padding:5px 16px;font-size:16px}.tools a.p{background:var(--accent);color:#fff;border-color:var(--accent)}
.q{display:grid;grid-template-columns:52px minmax(0,1fr) 180px;gap:18px;padding:30px 0;border-top:1px solid var(--line)}.q:first-child{border-top:0;padding-top:6px}
.num{font-size:30px;color:var(--accent);line-height:1}.margin{font-size:15px;color:var(--mut);border-left:1px solid var(--line);padding-left:16px;font-style:italic}.margin a{display:block;font-style:normal;color:var(--accent);text-decoration:underline;text-underline-offset:3px;margin-top:4px}
table{width:100%;border-collapse:collapse}th{font-variant:small-caps;letter-spacing:.06em;font-weight:600;text-align:left;border-bottom:2px solid var(--ink);padding:6px 0}td{border-bottom:1px solid var(--line);padding:8px 0}td+td,th+th{text-align:right;padding-left:12px}
.fig{display:flex;align-items:flex-end;gap:14px;height:150px;border-bottom:1px solid var(--ink)}.fig i{flex:1;background:var(--accent)}figcaption{font-style:italic;color:var(--mut);font-size:15px;margin-top:8px}
.big{font-size:26px;text-align:center;margin:0 0 30px}.big b{color:var(--accent);font-weight:600}
@media(max-width:760px){.wrap{padding:26px 14px}.lede{grid-template-columns:minmax(0,1fr);gap:22px}.lede h1{font-size:36px}.sheet{padding:20px 18px}.head h1{font-size:30px}
.q{grid-template-columns:34px minmax(0,1fr);gap:8px}.margin{grid-column:2;border-left:0;padding:0}.num{font-size:24px}.ent{font-size:19px}}
"""
def b_bar(on):
    nav = "".join(f'<a class="{"on" if c == on else ""}">{s}</a>' for c, s in COURSES)
    return f'<header class="mast d"><span class="brand">Better HSC Papers</span><em>A question bank arranged by the syllabus</em><nav class="toc">{nav}</nav></header><header class="m mbar"><b>Better HSC Papers</b><a>Contents</a></header>'
def b_home():
    ent = "".join(f'<a class="ent"><i>{r}.</i><span>{s}</span><span class="lead"></span><small>{n(c)}</small></a>' for r, (c, s) in zip(["I","II","III","IV","V","VI","VII"], COURSES))
    return b_bar(None) + f'<main class="wrap lede"><section><h1>Past trial questions, set out the way the syllabus is.</h1><p>{TOTAL:,} questions from {PAPERS} papers, each typed, rated for difficulty and given a worked solution.</p><div class="tools" style="justify-content:flex-start"><a class="p">Open a subject</a><a>My statistics</a><a>★ Saved</a></div></section><section class="sheet"><h3 class="sc">Contents</h3>{ent}</section></main>'
def b_course():
    qs = "".join(f'<article class="q"><div class="num">{i}</div><div><div>{text(q["question"])}</div>{img(q)}{opts(q)}</div><aside class="margin">{q["marks"]} mark{"s" if q["marks"]>1 else ""}, {DIFF[q["difficulty"]].lower()}<br>Ascham 2023, {q["ref"]}<br>Dot point {q["dotpoints"][0]}<a>Worked solution</a><a>Mark done</a><a>Save</a></aside></article>' for i, q in enumerate(QS, 1))
    return b_bar("advanced") + f'<main class="wrap"><div class="head"><h1>Mathematics Advanced</h1><p>{n("advanced")} questions, in syllabus order</p></div><div class="tools"><a>Topics ▾</a><a>Difficulty ▾</a><a>Show ▾</a><a>Search</a><a class="p">PDF builder (0)</a></div><div class="sheet">{qs}</div></main>'
def b_stats():
    rows = "".join(f"<tr><td>{t}</td><td>{p}%</td></tr>" for t, p in PCT)
    d = "".join(f"<tr><td>{t}</td><td>{p}%</td></tr>" for t, p in BYD)
    fig = "".join(f'<i style="height:{w*3}%"></i>' for w in WEEKS)
    return b_bar(None) + f'<main class="wrap"><div class="head"><h1>Your record</h1><p>Mathematics Advanced · sample data</p></div><p class="big"><b>412</b> questions and <b>861</b> marks completed. <b>193</b> dot points not yet started.</p><div class="lede"><section class="sheet"><h3 class="sc">Table 1. Progress by topic</h3><table><tr><th>Topic</th><th>Done</th></tr>{rows}</table></section><section class="sheet"><h3 class="sc">Table 2. By difficulty</h3><table><tr><th>Level</th><th>Done</th></tr>{d}</table><figure style="margin:26px 0 0"><div class="fig">{fig}</div><figcaption>Figure 1. Questions completed each week.</figcaption></figure></section></div></main>'

# ------------------------------------------------------------ C: dark and bold
C_CSS = """
:root{--bg:#f4f5f7;--rail:#14263d;--railink:#c3cedd;--panel:#fff;--raise:#eef1f5;--ink:#172030;--mut:#55606f;--line:#d9dee6;--accent:#1f4e8c;--a2:#1f4e8c;--on:#fff;--r:8px;--sans:Grotesk,sans-serif}
.dark{--bg:#10151d;--rail:#0c1118;--panel:#171e29;--raise:#212a37;--ink:#e8ecf2;--mut:#9ea9b9;--line:#2c3646;--accent:#8ab4e8;--a2:#8ab4e8;--on:#0d1520}
body{background:var(--bg);min-height:100vh}
.shell{display:grid;grid-template-columns:208px minmax(0,1fr);min-height:100vh}.rail{border-right:1px solid var(--line);padding:22px 12px;background:var(--rail)}.brand{font-weight:700;font-size:17px}.rail .brand{color:#fff}.rail .brand b{color:#9fc0ea}.top .brand b{color:var(--accent)}.rail .brand{padding:0 10px;display:block;margin-bottom:22px}
.rail a{display:block;padding:9px 12px;border-radius:6px;color:var(--railink);margin-bottom:2px}.rail a.on{background:#fff;color:#14263d;font-weight:700}.rail hr{border:0;border-top:1px solid #2c405c;margin:16px 8px}
.wrap{padding:32px 36px 90px;max-width:1100px;width:100%;min-width:0}
h1{font-size:34px;letter-spacing:-.025em}h1.hero{font-size:44px;max-width:760px}.sub{color:var(--mut);max-width:680px;margin:10px 0}
.btn{display:inline-block;border:1px solid var(--line);border-radius:8px;padding:7px 14px;background:var(--panel);font-size:14px;white-space:nowrap}.btn.p{background:var(--accent);border-color:var(--accent);color:var(--on);font-weight:700}
.gh{margin:30px 0 12px;font-size:13px;color:var(--a2);font-weight:700}
.cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:18px}
.card h3{font-size:16px}.card>b{display:block;font-size:30px;margin:14px 0 2px;color:var(--accent)}.card>span{display:block;color:var(--mut);font-size:13px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--line)}th{color:var(--mut);font-weight:500}
.cl{display:grid;grid-template-columns:290px minmax(0,1fr);gap:24px;align-items:start}
.fp{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:4px 16px 16px;font-size:13.5px}
.pt{font-size:12.5px;color:var(--a2);font-weight:700;margin:18px 0 8px;display:flex;justify-content:space-between}
.inp{display:block;width:100%;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:8px 11px;color:var(--mut)}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{border-radius:8px;padding:5px 10px;font-size:13px;background:var(--accent);color:var(--on);font-weight:500}
.seg{display:grid;grid-template-columns:repeat(3,1fr);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:3px;gap:3px;text-align:center}.seg span{padding:4px;border-radius:6px;color:var(--mut)}.seg .on{background:var(--raise);color:var(--ink)}
.cb{width:15px;height:15px;border-radius:4px;border:1px solid var(--line);background:var(--bg);flex:none;margin-top:2px;display:inline-grid;place-items:center;font-size:11px;font-weight:700;color:var(--on)}.cb.c{background:var(--accent);border-color:var(--accent)}.cb.c:after{content:"✓"}
.sw{display:flex;gap:9px;margin:6px 0}.tree>div{display:flex;gap:8px;padding:4px 0}.tree .l1{font-weight:700}.tree .l2{padding-left:16px}.tree .l3{padding-left:36px;color:var(--mut);font-size:13px}.tree .n{margin-left:auto;color:var(--mut);font-size:12px;padding-left:6px}.car{color:var(--mut);width:10px;flex:none}
.tool{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:14px 0;color:var(--mut);font-size:13.5px}
.gt{font-size:19px;margin:22px 0 12px;padding-left:12px;border-left:4px solid var(--a2)}
.q{margin-bottom:14px}.qh{display:flex;gap:10px;align-items:center;margin-bottom:10px;font-size:13px;color:var(--mut);flex-wrap:wrap}.tag{background:var(--a2);color:var(--on);border-radius:6px;padding:1px 9px;font-weight:700}
.q img{background:#fff;border-radius:8px;padding:10px}.opt{background:var(--raise);border-color:var(--raise)}.opt b{color:var(--a2)}.src{color:var(--mut);font-size:12.5px;margin-top:12px}.qf{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
.fab{position:fixed;right:22px;bottom:22px;background:var(--a2);color:var(--on);border-radius:99px;padding:11px 16px;font-weight:700;font-size:13px}
.rings{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:22px 0 12px}.rings .card{text-align:center}.ring{position:relative;width:120px;margin:0 auto 8px}.ring svg{display:block}.ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:24px}
.two{display:grid;grid-template-columns:1.3fr 1fr;gap:12px}.row{display:grid;grid-template-columns:minmax(0,1.3fr) 1fr 40px;gap:12px;align-items:center;padding:8px 0;font-size:14px}.tr{height:8px;background:var(--raise);border-radius:8px}.tr i{display:block;height:100%;border-radius:8px;background:var(--accent)}
@media(max-width:760px){.dph{flex-wrap:wrap;gap:4px 10px}}
.tabbar{position:fixed;left:0;right:0;bottom:0;background:var(--panel);border-top:1px solid var(--line);justify-content:space-around;padding:10px 0 14px;font-size:12px;color:var(--mut);z-index:5}.tabbar .on{color:var(--accent);font-weight:700}.top{justify-content:space-between;align-items:center;margin-bottom:20px;gap:8px}
.mb{display:none}.diffs{display:flex;justify-content:space-between}.diffs label{display:flex;gap:6px;align-items:center}.diffs .cb{margin:0}
.fl{display:grid;grid-template-columns:72px minmax(0,1fr);gap:8px;align-items:center;margin-bottom:8px}.fl .inp{color:var(--ink)}
.dpg{background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:var(--r);margin-bottom:16px}.dph{display:flex;gap:10px;padding:10px 16px;background:var(--raise);font-size:14px;line-height:1.45}.dph b{color:var(--accent);white-space:nowrap}.dph span{flex:1}.dph i{font-style:normal;color:var(--mut);white-space:nowrap;font-size:12.5px}
.uq{position:relative;padding:14px 16px 16px}.uh{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:6px}.uh>b{font-size:15px}.uh>b span{font-weight:400;color:var(--mut)}.df{display:inline-flex;gap:6px;align-items:center;font-size:12px;color:var(--mut)}
.ua{display:flex;gap:8px;align-items:center;font-size:13px;color:var(--mut)}.ib{display:inline-grid;place-items:center;width:28px;height:28px;border:1px solid var(--line);border-radius:6px}.ut{display:flex;gap:6px;margin:6px 0 10px}.mini{font-size:12.5px;padding:2px 10px;border:1px solid var(--line);border-radius:6px;color:var(--mut)}
.uo{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;margin:8px 0}.uo div{display:flex;gap:8px}.uq .src{margin-top:8px}.dpc{display:inline-block;border:1px solid var(--line);border-radius:99px;padding:0 8px;font-size:12px}.lk{display:inline-block;margin-top:8px;color:var(--accent);text-decoration:underline}.rep{position:absolute;right:12px;bottom:10px;color:var(--mut)}
.uh .grow{flex:1}
.sheet{position:fixed;inset:56px 0 0;overflow:hidden;z-index:4;border-radius:16px 16px 0 0}
@media(max-width:760px){.shell{grid-template-columns:minmax(0,1fr)}.wrap{padding:16px 16px 90px}h1{font-size:28px}h1.hero{font-size:30px}.cards,.rings{grid-template-columns:1fr 1fr}.two,.cl{grid-template-columns:minmax(0,1fr)}.cl>.fp{display:none}.mb{display:flex;gap:8px}.fab{bottom:66px;right:14px}.card>b{font-size:26px}}
"""
def c_shell(on, inner, tab):
    rail = '<nav class="rail d"><span class="brand">Better <b>HSC</b> Papers</span>' + f'<a class="{"on" if tab=="Home" else ""}">Home</a><a class="{"on" if tab=="Stats" else ""}">Statistics</a><a>★ Saved</a><hr>' + "".join(f'<a class="{"on" if c==on else ""}">{s}</a>' for c, s in COURSES) + "<hr><a>+ Question</a><a>⬆ Paper</a></nav>"
    bar = '<nav class="tabbar m">' + "".join(f'<a class="{"on" if t==tab else ""}">{t}</a>' for t in ["Home", "Subjects", "Saved", "Stats", "Me"]) + "</nav>"
    act = '<span class="mb"><a class="btn">Filters</a><a class="btn p">PDF builder 0</a></span>' if tab == "Subjects" else ""
    return f'<div class="shell">{rail}<main class="wrap"><div class="m top"><span class="brand">Better <b>HSC</b></span>{act}</div>{inner}</main></div>{bar}'
def c_home():
    card = lambda c, s: f'<a class="card"><h3>{s}</h3><b>{n(c)}</b><span>questions from {stats[c]["papers"]} papers</span></a>'
    rows = "".join(f'<tr><td>{p["label"]}</td><td>{dict(COURSES)[p["course"]]}</td><td>{p["count"]}</td></tr>' for p in sorted(json.load(open(os.path.join(H, "..", "data", "build", "stats.json")))["papers"], key=lambda p: p.get("indexed") or "", reverse=True)[:5])
    return c_shell(None, f'<h1 class="hero">Past HSC trial questions, sorted by syllabus dot point.</h1><p class="sub">Every question is typed out, tagged to the NESA syllabus, rated for difficulty from 1 to 5, and comes with a worked solution or sample answer.</p><div class="gh">Mathematics</div><div class="cards">{"".join(card(c,s) for c,s in COURSES[:4])}</div><div class="gh">Science</div><div class="cards">{"".join(card(c,s) for c,s in COURSES[4:])}</div><div class="gh">Indexed papers</div><table><tr><th>Paper</th><th>Course</th><th>Questions</th></tr>{rows}</table>', "Home")

def tree():
    syl = json.load(open(os.path.join(H, "..", "data", "syllabus", "advanced.json")))
    qs = json.load(open(os.path.join(H, "..", "data", "build", "advanced.json")))["questions"]
    cnt = lambda pre: sum(1 for q in qs if any(d.startswith(pre) for d in q["dotpoints"]))
    def row(cls, label, count, open_=False, caret=True):
        return f'<div class="{cls}"><span class="car">{("▾" if open_ else "▸") if caret else ""}</span><span class="cb c"></span><span>{label}</span><span class="n">{count}</span></div>'
    y = [y for y in syl["years"] if y["year"] == 12][0]
    out = [row("l1", "Year 11", cnt("11.")), row("l1", "Year 12", cnt("12."), True)]
    for i, t in enumerate(y["topics"]):
        ids = [p["id"] for s in t["subtopics"] for p in s["dotpoints"]]
        out.append(row("l2", t["name"], sum(1 for q in qs if set(ids) & set(q["dotpoints"])), i == 0))
        if i == 0:
            for p in t["subtopics"][0]["dotpoints"][:3]:
                out.append(row("l3", text(p["text"]), sum(1 for q in qs if p["id"] in q["dotpoints"]), caret=False))
    return "".join(out)
def fpanel():
    sel = lambda t: f'<div class="inp" style="color:var(--ink)">{t} ▾</div>'
    sw = lambda t, on=False: f'<div class="sw"><span class="cb{" c" if on else ""}"></span>{t}</div>'
    diff = "".join(f'<label title="{d}"><span class="cb c"></span>{i}</label>' for i, d in enumerate(["Easy","Moderate","Medium","Hard","Very hard"], 1))
    return (f'<aside class="fp"><div class="pt">Search</div><div class="inp">e.g. induction, Ascham, Q14</div><div class="pt">Difficulty</div><div class="diffs">{diff}</div>'
      '<div class="pt">Question type</div><div class="chips"><span class="chip">Multiple choice</span><span class="chip">Written</span></div>'
      '<div class="pt">Your progress</div><div style="color:var(--mut);margin-bottom:6px">412 of 4194 questions done</div><div class="tr" style="margin-bottom:10px"><i style="width:10%"></i></div><div class="seg"><span class="on">All</span><span>Uncompleted</span><span>Completed</span></div>'
      + sw("★ Saved questions only") + '<div class="pt">Answers</div>' + sw("Show all answers")
      + '<div class="pt">Sort &amp; group</div>' + f'<div class="fl"><span>Sort by:</span>{sel("Syllabus order")}</div><div class="fl"><span>Group by:</span>{sel("Topic")}</div><div class="fl"><span>Per page:</span>{sel("20")}</div>'
      + '<div class="pt">Topics &amp; dot points<span style="color:var(--mut);font-weight:400">clear</span></div>' + sw("Hide dot points with no questions", True)
      + f'<div class="tree">{tree()}</div><div class="pt">▸ Source papers</div><a class="btn">Reset all filters</a></aside>')
def c_course(sheet=False):
    syl = json.load(open(os.path.join(H, "..", "data", "syllabus", "advanced.json")))
    dptext = {p["id"]: p["text"] for y in syl["years"] for t in y["topics"] for st in t["subtopics"] for p in st["dotpoints"]}
    ic = lambda d: f'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">{d}</svg>'
    copy, dl = ic('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'), ic('<path d="M12 3v12m-5-5 5 5 5-5M5 21h14"/>')
    cards = []
    for i, q in enumerate(QS, 1):
        d = q["difficulty"]
        o = "" if q["kind"] != "mc" else '<div class="uo">' + "".join(f'<div><b>({"ABCD"[k]})</b><span>{text(v)}</span></div>' for k, v in enumerate(q["options"])) + "</div>"
        chips = " ".join(f'<span class="dpc">{x}</span>' for x in q["dotpoints"])
        first = q["dotpoints"][0]
        cards.append(f'<section class="dpg"><div class="dph"><b>{first}</b><span>{text(dptext[first])}</span><i>1 question</i></div><article class="q uq">'
          f'<div class="uh"><b>Question {i} <span>({q["marks"]} mark{"s" if q["marks"]>1 else ""})</span></b><span class="df">{dots(d)}{DIFF[d]}</span><span class="grow"></span><span class="ua"><a class="ib" title="Copy as image">{copy}</a><a class="ib" title="Download as PNG">{dl}</a><span class="cb"></span>Add to PDF</span></div>'
          f'<div class="ut"><a class="mini">Mark done</a><a class="mini">☆ Save</a></div><div>{text(q["question"])}</div>{img(q)}{o}'
          f'<div class="src">Source: Ascham 2023, {q["ref"]}{" (multiple choice)" if q["kind"]=="mc" else ""} · Dot point{"s" if len(q["dotpoints"])>1 else ""} {chips}</div><a class="lk">Show solution</a><span class="rep">⚠</span></article></section>')
    main = f'<section><h1>HSC Mathematics Advanced</h1><p class="sub">Question Bank by Topic</p><div class="tool"><span>{n("advanced")} questions</span><a class="btn">Add all shown to PDF</a></div>{"".join(cards)}</section>'
    extra = ('<div class="sheet m" style="display:block">' + fpanel().replace('<aside class="fp">', '<aside class="fp" style="height:100%;border-radius:16px 16px 0 0"><div class="pt" style="font-size:18px;color:var(--ink)">Filters<span class="btn">Close</span></div>') + '</div>') if sheet else ""
    return c_shell("advanced", f'<div class="d" style="justify-content:flex-end;display:flex"><a class="btn p">PDF builder 0</a></div><div class="cl">{fpanel()}{main}</div>{extra}<a class="fab">Reference sheet</a>', "Subjects")
def c_stats():
    def ring(v, p): return f'<div class="ring"><svg width="120" height="120" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="none" style="stroke:var(--line)" stroke-width="10"/><circle cx="60" cy="60" r="52" fill="none" style="stroke:var(--accent)" stroke-width="10" pathLength="100" stroke-dasharray="{p} 100" transform="rotate(-90 60 60)"/></svg><b>{v}</b></div>'
    rings = "".join(f'<div class="card">{ring(v,p)}<span>{l}</span></div>' for (v, l), p in zip(TILES, [42, 38, 36, 64]))
    row = lambda l: "".join(f'<div class="row"><span>{t}</span><span class="tr"><i style="width:{p}%"></i></span><span>{p}%</span></div>' for t, p in l)
    return c_shell(None, f'<h1>Statistics</h1><p class="sub">Mathematics Advanced · sample data</p><div class="rings">{rings}</div><div class="two"><section class="card"><h3>Topics</h3>{row(PCT)}</section><section class="card"><h3>Difficulty</h3>{row(BYD)}<p><a class="btn">Export .xlsx</a></p></section></div>', "Stats")

for key, css, pages in [("a-minimal", A_CSS, (a_home, a_course, a_stats)), ("b-editorial", B_CSS, (b_home, b_course, b_stats)), ("c-dark", C_CSS, (c_home, c_course, c_stats))]:
    os.makedirs(os.path.join(H, key), exist_ok=True)
    for name, fn in zip(("home", "course", "stats"), pages):
        open(os.path.join(H, key, name + ".html"), "w").write(page(f"{key} {name}", css, fn()))
open(os.path.join(H,"c-dark","filters.html"),"w").write(page("c filters",C_CSS,c_course(True)))
open(os.path.join(H,"c-dark","course-dark.html"),"w").write(page("c dark",C_CSS,c_course()).replace("<body>",'<body class="dark">'))
open(os.path.join(H,"c-dark","home-dark.html"),"w").write(page("c dark home",C_CSS,c_home()).replace("<body>",'<body class="dark">'))
