#!/usr/bin/env python3
"""THSC Online helper: list trial papers, pick the next ones to index, download PDFs, keep the ledger.

  python3 scripts/thsc.py list [--course extension2]          # all candidate papers (JSON lines)
  python3 scripts/thsc.py pick                                 # today's papers: 1 per subject in DAILY (newest first)
  python3 scripts/thsc.py pick 1 --course physics              # a replacement paper for one subject
  python3 scripts/thsc.py remaining                            # refresh data/remaining.json
  python3 scripts/thsc.py download <course> "<title>" <out.pdf>
  python3 scripts/thsc.py mark <course> "<title>" indexed|skipped "<paper-id or reason>"

Candidates = trial papers listed on the THSC Online year-12 trial pages for each subject (see PAGES);
see candidates() for the order: current-syllabus papers first, then older-syllabus ones (INDEXING.md §1b).  The ledger (data/ledger.json) records every paper already indexed or skipped.
"""
import gzip, html, json, os, re, sys, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LEDGER = os.path.join(ROOT, "data/ledger.json")
COURSES = ["standard2", "advanced", "extension1", "extension2", "physics", "chemistry", "biology"]
DAILY = ["extension1", "extension2", "physics", "chemistry"]   # subjects indexed each day (Advanced and Biology paused)
PAGES = {"standard2": "Maths/trialpapers_general.html", "advanced": "Maths/trialpapers_advanced.html", "extension1": "Maths/trialpapers_extension1.html",
         "extension2": "Maths/trialpapers_extension2.html", "physics": "Physics/trialpapers.html",
         "chemistry": "Chemistry/trialpapers.html",
         "biology": "Biology/trialpapers.html"}
PAGE = "https://thsconline.github.io/s/yr12/{}"
API = "https://www.thsconline.net/api/v1"
MIN_YEAR = {"standard2": 2019, "advanced": 2019, "extension1": 2019, "extension2": 2020, "physics": 2019, "chemistry": 2019, "biology": 2019}
UA = {"User-Agent": "Mozilla/5.0 (hscmathsquestions indexer)"}


def get(url, binary=False):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=120) as r:
        data = r.read()
    return data if binary else data.decode("utf-8", "replace")


def ledger():
    try:
        return json.load(open(LEDGER))
    except FileNotFoundError:
        return {"papers": []}


def key(course, title):
    return f"{course}|{title}"


def listing(course):
    page = get(PAGE.format(PAGES[course]))
    out = []
    for viewno, title in re.findall(r"pdf\(this,\s*'?([0-9A-Za-z]+)'?\)\">([^<]+)</a>", page):
        title = html.unescape(title).strip()
        m = re.match(r"(.+?) (\d{4})\b(.*)$", title)
        if not m:
            continue
        school, year, rest = m.group(1), int(m.group(2)), m.group(3)
        out.append({"course": course, "viewno": viewno, "title": title, "school": school, "year": year,
                    "solutions": "w. sol" in rest})
    return out


NO_SOL = {"biology"}   # courses that also take papers without solutions (we write the sample answers)
REMAINING = os.path.join(ROOT, "data/remaining.json")


def school_year(course, title):
    m = re.match(r"(.+?) (\d{4})\b", title)
    return (course, m.group(1), int(m.group(2))) if m else (course, title, 0)


def candidates(course=None):
    """Un-indexed papers. tier 1: current syllabus with solutions; tier 2: current syllabus without
    solutions (NO_SOL courses only); tier 3: older syllabus with solutions."""
    papers = ledger()["papers"]
    done = {p["key"] for p in papers}
    res = []
    for c in ([course] if course else COURSES):
        seen = {school_year(c, p["title"]) for p in papers if p["course"] == c}
        found = []
        for p in listing(c):
            if p["year"] >= MIN_YEAR[c]:
                tier = 1 if p["solutions"] else 2 if c in NO_SOL else None
            else:
                tier = 3 if p["solutions"] else None
            if tier and key(c, p["title"]) not in done:
                found.append(dict(p, tier=tier))
        for p in sorted(found, key=lambda p: p["tier"]):
            sy = school_year(c, p["title"])
            if p["tier"] == 1 or sy not in seen:
                seen.add(sy)
                res.append(p)
    return res


def remaining(courses=None):
    """Write data/remaining.json (papers left to index per course, shown on the homepage)."""
    try:
        data = json.load(open(REMAINING))
    except FileNotFoundError:
        data = {}
    for c in courses or COURSES:
        data[c] = len(candidates(c))
    json.dump(data, open(REMAINING, "w"), indent=1)
    print(json.dumps(data))


def pick(n=1, courses=None):
    """n papers for each course in `courses` (default DAILY), newest year first."""
    chosen = []
    for c in courses or DAILY:
        chosen += sorted(candidates(c), key=lambda p: (p["tier"], -p["year"], p["school"]))[:n]
    return chosen


def download(course, title, out):
    viewno = next((p["viewno"] for p in listing(course) if p["title"] == title), None)
    if not viewno:
        sys.exit(f"Not found on THSC listing: {course} / {title}")
    t = re.sub(r"[^A-Za-z0-9._\- ()]", "", title)
    try:
        meta = json.loads(get(f"{API}/getmetadata/{viewno}/{urllib.parse.quote(t)}"))
    except Exception:
        meta = {}
    try:  # current THSC endpoint: whole PDF in one request
        pdf = get(f"https://www.thsconline.net/s/d/{viewno}/{urllib.parse.quote(t)}", binary=True)
    except Exception as e:
        sys.exit(f"THSC has no downloadable file for '{title}' ({e}).")
    if not pdf.startswith(b"%PDF-"):
        sys.exit("Downloaded data is not a PDF")
    open(out, "wb").write(pdf)
    print(json.dumps({"file": out, "original": meta.get("originalFileName"), "bytes": len(pdf), "viewno": viewno}))


def mark(course, title, status, note):
    L = ledger()
    L["papers"] = [p for p in L["papers"] if p["key"] != key(course, title)]
    import datetime
    L["papers"].append({"key": key(course, title), "course": course, "title": title, "status": status,
                        "note": note, "date": datetime.date.today().isoformat()})
    L["papers"].sort(key=lambda p: p["key"])
    json.dump(L, open(LEDGER, "w"), indent=1, ensure_ascii=False)
    print("ledger:", status, course, title)
    if course in COURSES:
        try:
            remaining([course])
        except Exception as e:
            print("warning: remaining.json not updated:", e, file=sys.stderr)


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    if a[0] == "list":
        c = a[a.index("--course") + 1] if "--course" in a else None
        for p in candidates(c):
            print(json.dumps(p))
    elif a[0] == "pick":
        n = int(a[1]) if len(a) > 1 and a[1].isdigit() else 1
        if "--course" not in a and n != 1:   # daily quota is fixed: 1 paper per subject in DAILY (Advanced paused)
            print(f"note: daily quota is 1 paper each for {', '.join(DAILY)} — ignoring {n}; see INDEXING.md", file=sys.stderr)
            n = 1
        for p in pick(n, [a[a.index("--course") + 1]] if "--course" in a else None):
            print(json.dumps(p))
    elif a[0] == "remaining":
        remaining()
    elif a[0] == "download":
        download(a[1], a[2], a[3])
    elif a[0] == "mark":
        mark(a[1], a[2], a[3], a[4] if len(a) > 4 else "")
    else:
        sys.exit(__doc__)
