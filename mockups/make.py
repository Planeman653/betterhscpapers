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
:root{--bg:#090a0f;--panel:#13151e;--ink:#f2f3f8;--mut:#a5a9bb;--line:#262a38;--accent:#a78bfa;--a2:#34d8c4;--r:14px;--sans:Grotesk,sans-serif}
body{background:radial-gradient(900px 500px at 75% -10%,#3b2a7a66,transparent),radial-gradient(700px 500px at 0 100%,#0d5c5540,transparent),var(--bg);min-height:100vh}
.shell{display:grid;grid-template-columns:224px minmax(0,1fr);min-height:100vh}.rail{border-right:1px solid var(--line);padding:22px 14px;background:#0c0d14cc}.rail .brand{font-weight:700;font-size:17px;padding:0 10px;display:block;margin-bottom:22px}
.rail a{display:flex;justify-content:space-between;padding:9px 12px;border-radius:10px;color:var(--mut);margin-bottom:2px}.rail a.on{background:linear-gradient(90deg,#a78bfa33,#34d8c41a);color:var(--ink);box-shadow:inset 2px 0 0 var(--accent)}.rail hr{border:0;border-top:1px solid var(--line);margin:16px 8px}
.wrap{padding:36px 40px 90px;max-width:1100px;width:100%}
.grad{background:linear-gradient(90deg,var(--accent),var(--a2));-webkit-background-clip:text;background-clip:text;color:transparent}
h1.hero{font-size:60px;letter-spacing:-.035em;font-weight:700;max-width:720px}.sub{color:var(--mut);font-size:18px;max-width:560px}
.btn{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:8px 18px;background:var(--panel);font-size:14px}.btn.p{background:linear-gradient(90deg,var(--accent),var(--a2));color:#090a0f;font-weight:700;border:0}
.bento{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:36px}.card{background:linear-gradient(160deg,#181b27,#10121a);border:1px solid var(--line);border-radius:var(--r);padding:20px;box-shadow:0 20px 40px -30px #000}
.card>b{display:block;font-size:30px;font-weight:700;letter-spacing:-.02em;margin-top:26px}.card span{color:var(--mut);font-size:13px}.card h3{font-size:17px}.card.w{grid-column:span 2}.card.w h3{font-size:24px}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0 22px}.chip{border:1px solid var(--line);border-radius:999px;padding:5px 14px;font-size:13px;color:var(--mut)}.chip.on{border-color:var(--accent);color:var(--ink);background:#a78bfa1f}
.q{margin-bottom:16px}.qh{display:flex;gap:12px;align-items:center;margin-bottom:12px;font-size:13px;color:var(--mut);flex-wrap:wrap}.tag{background:#34d8c41f;color:var(--a2);border-radius:6px;padding:2px 8px;font-weight:500}.grow{flex:1}
.q img{background:#fff;border-radius:10px;padding:10px}.opt b{color:var(--a2)}.qf{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}
.rings{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:24px 0 14px}.rings .card{text-align:center}.ring{width:120px;height:120px;margin:0 auto 10px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(var(--panel) 58%,transparent 60%),conic-gradient(var(--accent),var(--a2) var(--p),var(--line) 0);font-size:24px;font-weight:700}
.two{display:grid;grid-template-columns:1.3fr 1fr;gap:14px}.row{display:grid;grid-template-columns:minmax(0,1.3fr) 1fr 40px;gap:12px;align-items:center;padding:8px 0;font-size:14px}.tr{height:8px;background:#232736;border-radius:8px}.tr i{display:block;height:100%;border-radius:8px;background:linear-gradient(90deg,var(--accent),var(--a2));box-shadow:0 0 12px #a78bfa80}
.tabbar{position:fixed;left:0;right:0;bottom:0;background:#0f1118f2;border-top:1px solid var(--line);justify-content:space-around;padding:10px 0 14px;font-size:12px;color:var(--mut);z-index:5}.tabbar .on{color:var(--accent)}.top{justify-content:space-between;align-items:center;margin-bottom:22px}
@media(max-width:760px){.shell{grid-template-columns:minmax(0,1fr)}.wrap{padding:18px 16px 90px}h1.hero{font-size:38px}.bento{grid-template-columns:1fr 1fr}.rings{grid-template-columns:1fr 1fr}.two{grid-template-columns:minmax(0,1fr)}.card>b{margin-top:14px;font-size:24px}.card.w{order:-1}}
"""
def c_shell(on, inner, tab):
    rail = '<nav class="rail d"><span class="brand">Better <span class="grad">HSC</span></span>' + f'<a class="{"on" if tab=="Home" else ""}">Home</a><a class="{"on" if tab=="Stats" else ""}">Statistics</a><a>★ Saved</a><hr>' + "".join(f'<a class="{"on" if c==on else ""}">{s}</a>' for c, s in COURSES) + "<hr><a>+ Question</a><a>⬆ Paper</a></nav>"
    bar = '<nav class="tabbar m">' + "".join(f'<a class="{"on" if t==tab else ""}">{t}</a>' for t in ["Home", "Subjects", "Saved", "Stats", "Me"]) + "</nav>"
    return f'<div class="shell">{rail}<main class="wrap"><div class="m top"><b>Better <span class="grad">HSC</span> Papers</b><a class="btn">Search</a></div>{inner}</main></div>{bar}'
def c_home():
    cards = "".join(f'<a class="card{" w" if c=="advanced" else ""}"><h3>{s}</h3><b class="{"grad" if c=="advanced" else ""}">{n(c)}</b><span>questions · {stats[c]["papers"]} papers</span></a>' for c, s in COURSES)
    return c_shell(None, f'<h1 class="hero">Practise the <span class="grad">exact dot point</span> you’re stuck on.</h1><p class="sub">{TOTAL:,} HSC trial questions with worked solutions.</p><a class="btn p">Start practising</a> <a class="btn">My progress</a><div class="bento">{cards}</div>', "Home")
def c_course():
    qs = "".join(f'<article class="card q"><div class="qh"><span class="tag">Q{i}</span><span>{q["marks"]} mark{"s" if q["marks"]>1 else ""}</span>{dots(q["difficulty"])}<span class="grow"></span><span>Ascham 2023 · {q["ref"]}</span></div><div>{text(q["question"])}</div>{img(q)}{opts(q)}<div class="qf"><a class="btn p">Show solution</a><a class="btn">✓ Done</a><a class="btn">☆ Save</a><a class="btn">+ PDF</a></div></article>' for i, q in enumerate(QS, 1))
    chips = '<div class="chips"><span class="chip on">All topics</span>' + "".join(f'<span class="chip">{t}</span>' for t in TOPICS[:4]) + '<span class="chip on">Difficulty 1–5</span><span class="chip">Filters</span></div>'
    return c_shell("advanced", f'<h1 style="font-size:36px;letter-spacing:-.025em">Mathematics <span class="grad">Advanced</span></h1>{chips}{qs}', "Subjects")
def c_stats():
    rings = "".join(f'<div class="card"><div class="ring" style="--p:{p}%">{v}</div><span>{l}</span></div>' for (v, l), p in zip(TILES, [42, 38, 36, 64]))
    row = lambda l: "".join(f'<div class="row"><span>{t}</span><span class="tr"><i style="width:{p}%"></i></span><span>{p}%</span></div>' for t, p in l)
    return c_shell(None, f'<h1 style="font-size:36px">Your <span class="grad">progress</span></h1><p class="sub" style="font-size:14px">Mathematics Advanced · sample data</p><div class="rings">{rings}</div><div class="two"><section class="card"><h3>Topics</h3>{row(PCT)}</section><section class="card"><h3>Difficulty</h3>{row(BYD)}<p><a class="btn">Export .xlsx</a></p></section></div>', "Stats")

for key, css, pages in [("a-minimal", A_CSS, (a_home, a_course, a_stats)), ("b-editorial", B_CSS, (b_home, b_course, b_stats)), ("c-dark", C_CSS, (c_home, c_course, c_stats))]:
    os.makedirs(os.path.join(H, key), exist_ok=True)
    for name, fn in zip(("home", "course", "stats"), pages):
        open(os.path.join(H, key, name + ".html"), "w").write(page(f"{key} {name}", css, fn()))
