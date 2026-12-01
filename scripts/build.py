#!/usr/bin/env python3
"""Validate every paper in data/papers/ and build the per-course files the site loads.

    python3 scripts/build.py          # validate + write data/build/*.json
    python3 scripts/build.py --check  # validate only

Paper file schema (data/papers/<course>/<paper-id>.json):
{
  "id": "ext2-2025-abbotsleigh",            # unique, equals file name
  "course": "extension2",                   # course of the PAPER
  "school": "Abbotsleigh", "year": 2025, "type": "Trial",   # or "HSC"
  "thsc": {"viewno": "5348", "title": "Abbotsleigh 2025 w. sol"},   # optional
  "indexed": "2026-11-11",
  "answers": "worked" | "short",
  "dropped": [{"ref": "Q14(c)", "reason": "Not in 2024 syllabus: ..."}],
  "questions": [{
     "ref": "Q11(b)(ii)",                   # reference in the original paper
     "kind": "mc" | "written",
     "marks": 2,
     "difficulty": 1-5,
     "course": "extension2",                # optional: page it belongs on (defaults to paper course)
     "dotpoints": ["12.3.4.2", ...],        # first one is the primary (used for grouping)
     "question": "Markdown with $LaTeX$",
     "options": ["...", "...", "...", "..."],   # MC only, A-D
     "images": ["assets/img/<paper-id>/q11b.png"],
     "answer": "Markdown with $LaTeX$",     # worked solution (or short answer)
     "answer_images": [],
     "correct": "B",                        # MC only
     "answer_type": "worked"|"short"|"sample",   # optional per-question override of the paper's "answers"
     "source": "...", "credit": "...",      # community submissions only: shown instead of the paper label
     "prev": [{"ref","marks","question","answer"}]   # community only: earlier parts given explicitly
  }]
}
Community submissions live in data/papers/<course>/community-<course>.json with
"school": "Community", "type": "Submitted", "label": "Community submissions", "community": true.
"""
import json, os, re, sys, glob, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSES = ["standard2", "advanced", "extension1", "extension2", "physics", "chemistry", "biology"]
LABEL = {"standard2": "Mathematics Standard 2", "advanced": "Mathematics Advanced", "extension1": "Mathematics Extension 1",
         "extension2": "Mathematics Extension 2", "physics": "Physics", "chemistry": "Chemistry", "biology": "Biology"}


def load_syllabus(c):
    d = json.load(open(os.path.join(ROOT, "data/syllabus", c + ".json")))
    dps = {}
    for y in d["years"]:
        for t in y["topics"]:
            for s in t["subtopics"]:
                for p in s["dotpoints"]:
                    dps[p["id"]] = (t["id"], s["id"])
    return dps


def balanced_dollars(text):
    t = re.sub(r"\\\$", "", text or "")
    t = t.replace("$$", "")
    return t.count("$") % 2 == 0


ROMAN = {"i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5, "vi": 6, "vii": 7, "viii": 8, "ix": 9, "x": 10}


def ref_key(ref):
    """Q16(a)(iv) -> (16, 1, 4) for ordering parts within a paper."""
    m = re.match(r"\s*Q?(\d+)", ref or "")
    key = [int(m.group(1)) if m else 0]
    for lvl, b in enumerate(re.findall(r"\(([^)]*)\)", ref or "")):
        b = b.strip().lower()
        # roman parts: below a letter, or directly under the question (Q15(i), Q15(ii) ...)
        if b in ROMAN and (lvl >= 1 or b not in "abcdefgh"):
            key.append(ROMAN[b])
        elif b.isdigit():
            key.append(int(b))
        else:
            key.append(ord(b[0]) - 96 if b else 0)
    return tuple(key)


def ref_group(ref):
    """Q16(a)(iv) -> 'Q16(a)';  Q23(b) -> 'Q23';  Q7 -> None."""
    m = re.match(r"^(.*)\([^()]*\)\s*$", (ref or "").strip())
    return m.group(1) if m and "(" in ref else None


UNSAFE = re.compile(r"<\s*/?\s*(script|iframe|object|embed|style|form|input|button|link|meta|base)\b|\bon[a-z]+\s*=|javascript:|data:text/html", re.I)
TEXT_FIELDS = ("question", "answer", "source", "credit", "ref")


def unsafe_text(q):
    """Fields with markup that must never reach the site (the page also sanitises, this is a second gate)."""
    vals = [q.get(k) for k in TEXT_FIELDS] + list(q.get("options", []))
    for x in q.get("prev", []) or []:
        vals += [x.get("question"), x.get("answer"), x.get("ref")]
    return [v for v in vals if isinstance(v, str) and UNSAFE.search(v)]


PREV_FIELDS = ("ref", "kind", "marks", "question", "options", "images", "answer", "answer_images", "correct")


def add_previous_parts(items, dropped):
    """Give each sub-part the earlier sub-parts of the same part (same paper), incl. dropped ones."""
    parts = [(ref_key(it["ref"]), it["ref"], {k: it[k] for k in PREV_FIELDS if k in it}) for it in items]
    for d in dropped:
        # a dropped ref may cover a range, e.g. Q12(a)-(b): file it under its first part
        first = re.split(r"\s*[-\u2013,]\s*", d.get("ref", ""))[0]
        parts.append((ref_key(first), first, {"ref": d.get("ref"), "dropped": d.get("reason", "")}))
    for it in items:
        g = ref_group(it["ref"])
        if not g:
            continue
        # Only sub-parts share context: Q12(c)(iii) gets Q12(c)(i)-(ii); Q12(d) gets nothing
        # (Q12(a)-(c) are separate parts). Exception: roman parts directly under a question, Q15(ii).
        last = re.findall(r"\(([^)]*)\)", it["ref"])[-1].strip().lower()
        if "(" not in g and not (last in ROMAN and last not in "abcdefgh"):
            continue
        k = ref_key(it["ref"])
        prev = sorted((p for p in parts if p[1].startswith(g + "(") and p[0] < k), key=lambda p: p[0])
        if prev:
            it["prev"] = [p[2] for p in prev]


def main():
    check_only = "--check" in sys.argv
    syl = {c: load_syllabus(c) for c in COURSES}
    errors, out = [], {c: {"papers": {}, "questions": []} for c in COURSES}
    papers_meta = []
    for path in sorted(glob.glob(os.path.join(ROOT, "data/papers/*/*.json"))):
        rel = os.path.relpath(path, ROOT)
        try:
            p = json.load(open(path))
        except Exception as e:
            errors.append(f"{rel}: invalid JSON: {e}"); continue
        pid = p.get("id")
        if pid != os.path.splitext(os.path.basename(path))[0]:
            errors.append(f"{rel}: id '{pid}' must equal file name")
        if p.get("course") not in COURSES:
            errors.append(f"{rel}: bad course {p.get('course')}")
            continue
        label = p.get("label") or f"{p['school']} {p['year']} {p.get('type', 'Trial')}"
        community = bool(p.get("community"))
        meta = {"id": pid, "course": p["course"], "school": p["school"], "year": p["year"],
                "type": p.get("type", "Trial"), "label": label, "answers": p.get("answers", "worked"),
                "thsc": p.get("thsc"), "indexed": p.get("indexed"),
                "count": len(p.get("questions", [])), "dropped": len(p.get("dropped", []))}
        papers_meta.append(meta)
        seen, paper_items = set(), []
        for i, q in enumerate(p.get("questions", []), 1):
            where = f"{rel} #{i} ({q.get('ref')})"
            c = q.get("course", p["course"])
            if c not in COURSES:
                errors.append(f"{where}: bad course {c}"); continue
            for k in ("ref", "kind", "marks", "difficulty", "dotpoints", "question", "answer"):
                if k not in q:
                    errors.append(f"{where}: missing '{k}'")
            if q.get("kind") not in ("mc", "written"):
                errors.append(f"{where}: kind must be mc|written")
            if q.get("kind") == "mc" and len(q.get("options", [])) != 4:
                errors.append(f"{where}: MC needs 4 options")
            if not isinstance(q.get("difficulty"), int) or not 1 <= q.get("difficulty", 0) <= 5:
                errors.append(f"{where}: difficulty must be int 1-5")
            if not q.get("dotpoints"):
                errors.append(f"{where}: needs at least one dot point")
            for d in q.get("dotpoints", []):
                if d not in syl[c]:
                    errors.append(f"{where}: dot point {d} not in {c} syllabus")
            for img in q.get("images", []) + q.get("answer_images", []):
                if not os.path.exists(os.path.join(ROOT, img)):
                    errors.append(f"{where}: missing image {img}")
            for fld in ("question", "answer"):
                if not balanced_dollars(q.get(fld)):
                    errors.append(f"{where}: unbalanced $ in {fld}")
            for o in q.get("options", []):
                if not balanced_dollars(o):
                    errors.append(f"{where}: unbalanced $ in option")
            if unsafe_text(q):
                errors.append(f"{where}: HTML/script is not allowed in question text")
            if q.get("answer_type") not in (None, "worked", "short", "sample"):
                errors.append(f"{where}: answer_type must be worked|short|sample")
            if "prev" in q and not community:
                errors.append(f"{where}: 'prev' is computed automatically (only community questions give it)")
            for x in q.get("prev", []) or []:
                if not x.get("question") and not x.get("images"):
                    errors.append(f"{where}: previous part {x.get('ref')} has no question text or image")
                for fld in ("question", "answer"):
                    if not balanced_dollars(x.get(fld)):
                        errors.append(f"{where}: unbalanced $ in previous part {x.get('ref')} {fld}")
            ref = q.get("ref")
            if ref in seen:
                errors.append(f"{where}: duplicate ref {ref}")
            seen.add(ref)
            if q.get("dotpoints") and q["dotpoints"][0] in syl[c]:
                t, s = syl[c][q["dotpoints"][0]]
            else:
                t = s = None
            item = dict(q)
            if community and q.get("submission_id"):
                qid = f"fs-{q['submission_id']}"          # typed-out copy of a live photo submission: keeps its id
            elif community and q.get("queue_id"):
                qid = f"{pid}-{q['queue_id']}"           # published from the solution queue (Firestore id)
            elif community and q.get("issue"):
                qid = f"{pid}-{q['issue']}"              # legacy GitHub-issue submissions; stable when others are deleted
            else:
                qid = f"{pid}-{i:03d}"
            item.update({"id": qid, "paper": pid, "course": c, "topic": t, "subtopic": s, "seq": i})
            item.setdefault("images", []); item.setdefault("answer_images", [])
            out[c]["questions"].append(item)
            out[c]["papers"][pid] = meta
            paper_items.append(item)
        if not community:
            add_previous_parts(paper_items, p.get("dropped", []))
    if errors:
        print("\n".join(errors)); print(f"\n{len(errors)} error(s)"); sys.exit(1)
    total = sum(len(out[c]["questions"]) for c in COURSES)
    print(f"OK: {len(papers_meta)} papers, {total} questions "
          + ", ".join(f"{c}={len(out[c]['questions'])}" for c in COURSES))
    if check_only:
        return
    os.makedirs(os.path.join(ROOT, "data/build"), exist_ok=True)
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    for c in COURSES:
        out[c]["generated"] = now
        out[c]["course"] = c
        json.dump(out[c], open(os.path.join(ROOT, "data/build", c + ".json"), "w"),
                  ensure_ascii=False, separators=(",", ":"))
    stats = {"generated": now,
             "courses": {c: {"name": LABEL[c], "questions": len(out[c]["questions"]),
                             "papers": len(out[c]["papers"])} for c in COURSES},
             "papers": sorted(papers_meta, key=lambda m: (-m["year"], m["course"], m["school"]))}
    json.dump(stats, open(os.path.join(ROOT, "data/build/stats.json"), "w"), ensure_ascii=False, indent=1)
    # queue id -> published question id, so the site can show queued questions as "Live"
    done = {q["queue_id"]: q["id"] for c in COURSES for q in out[c]["questions"] if q.get("queue_id")}
    json.dump(done, open(os.path.join(ROOT, "data/build/queue_done.json"), "w"), indent=0)
    sk = os.path.join(ROOT, "data/queue_skipped.json")
    skipped = {k: v.get("reason", "") for k, v in (json.load(open(sk)) if os.path.exists(sk) else {}).items()}
    json.dump(skipped, open(os.path.join(ROOT, "data/build/queue_skipped.json"), "w"), indent=0)
    fr = os.path.join(ROOT, "data/flags_resolved.json")   # reports resolved by the daily task: flag id -> {note, at}
    json.dump(json.load(open(fr)) if os.path.exists(fr) else {}, open(os.path.join(ROOT, "data/build/flags_resolved.json"), "w"), indent=0)
    up = os.path.join(ROOT, "data/uploads_done.json")   # uploaded papers: id -> {paper} | {skipped}
    json.dump(json.load(open(up)) if os.path.exists(up) else {}, open(os.path.join(ROOT, "data/build/uploads_done.json"), "w"), indent=0)


if __name__ == "__main__":
    main()
