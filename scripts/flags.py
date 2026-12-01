#!/usr/bin/env python3
"""Admin inbox: question reports (Firestore collection `flags`, publicly readable).
The daily task reads each open report, fixes the question in the repo when the report is right, and records the
outcome in data/flags_resolved.json (build.py publishes it; admin.html shows those reports as Resolved).

    python3 scripts/flags.py list                      # open reports (not resolved in Firestore or in data/flags_resolved.json)
    python3 scripts/flags.py show <flag-id>            # the report + the question as currently on the site (text, answer, tags)
    python3 scripts/flags.py resolve <flag-id> "what you did"   # record the outcome (fixed, or "No change: reason")
"""
import datetime, importlib.util, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "data/flags_resolved.json")
spec = importlib.util.spec_from_file_location("hsc_queue", os.path.join(ROOT, "scripts/queue.py"))
Q = importlib.util.module_from_spec(spec); spec.loader.exec_module(Q)


def resolved():
    return json.load(open(RES)) if os.path.exists(RES) else {}


def open_flags():
    done = resolved()
    out = [f for f in Q.fetch_queue("flags") if f.get("status") != "resolved" and f["_id"] not in done]
    return sorted(out, key=lambda f: f.get("created", 0))


def question(course, qid):
    fp = os.path.join(ROOT, "data/build", f"{course}.json")
    if not os.path.exists(fp):
        return None
    return next((q for q in json.load(open(fp))["questions"] if q["id"] == qid), None)


def main():
    a = sys.argv[1:]
    if not a or a[0] not in ("list", "show", "resolve"):
        sys.exit(__doc__)
    if a[0] == "list":
        fl = open_flags()
        for f in fl:
            print(f"{f['_id']}  {f.get('course')}  {f.get('qid')}  [{f.get('reason')}]  {(f.get('note') or '')[:120]!r}")
        print(f"{len(fl)} open report(s)")
    elif a[0] == "show":
        f = next((x for x in Q.fetch_queue("flags") if x["_id"] == a[1]), None)
        if not f:
            sys.exit("no such report")
        print(json.dumps({k: f.get(k) for k in ("_id", "course", "qid", "label", "reason", "note", "name", "status")}, indent=1))
        q = question(f.get("course"), f.get("qid"))
        print(json.dumps(q, indent=1, ensure_ascii=False) if q else "(question not in data/build — a community question in Firestore, or already deleted)")
    else:
        if len(a) < 3:
            sys.exit('usage: flags.py resolve <flag-id> "what you did"')
        r = resolved()
        r[a[1]] = {"note": a[2], "at": datetime.date.today().isoformat()}
        json.dump(r, open(RES, "w"), indent=1, ensure_ascii=False)
        print("recorded", a[1])


if __name__ == "__main__":
    main()
