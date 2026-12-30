#!/usr/bin/env python3
"""
backfill.py: gather real, linked reporting for days with no articles.

This script never writes articles. It collects the facts that /backfill writes
from, and checks the drafts afterwards.

  gaps      [--since D] [--until D]        list days with no articles
  fetch     [--since D] [--until D]        save each missing day's events to
                                           _backfill/D.json (skips saved days)
  coverage  D "key words" [--days N]       which panel outlets covered a story
  validate  [FILE ...]                     check drafts (default: new, uncommitted ones)

Events come from Wikipedia's Current Events portal, which links each item to the
original reporting. Coverage comes from the GDELT news index. Neither needs a key.
GDELT can miss stories, so confirm low counts with a web search.
Only the Python standard library is used.
"""
import argparse
import datetime as dt
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ARTICLES = ROOT / "_articles"
OUT = ROOT / "_backfill"
UA = {"User-Agent": "news-backfill-script/1.0"}
GENERIC = {"articles", "index"}


def day(s):
    return dt.date.fromisoformat(s)


def get(url, pause=8, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read().decode("utf-8", "replace")
        except (urllib.error.URLError, TimeoutError) as e:
            code = getattr(e, "code", None)
            if i == tries - 1 or (code and code not in (429, 500, 502, 503, 504)):
                raise
            time.sleep(pause * (i + 1))


def missing(since, until):
    have = {p.name[:10] for p in ARTICLES.glob("*.md")}
    n = (until - since).days + 1
    days = [since + dt.timedelta(i) for i in range(n)]
    return [d for d in days if d.isoformat() not in have]


# --- events -----------------------------------------------------------------

def plain(s):
    s = re.sub(r"\{\{convert\|([^|}]*)\|([^|}]*)[^}]*\}\}", r"\1 \2", s)
    s = re.sub(r"\{\{M\|[^|}]*\|([^|}]*)[^}]*\}\}", r"magnitude \1", s)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", s)
    return re.sub(r"\s+", " ", s.replace("'''", "").replace("''", "")).strip()


def parse_events(wikitext):
    events, section, topics = [], "", {}
    for line in re.sub(r"<!--.*?-->", "", wikitext, flags=re.S).splitlines():
        line = line.strip()
        head = re.fullmatch(r"'''(.+?)'''|;\s*(.+)", line)
        if head:
            section, topics = plain(head[1] or head[2]), {}
            continue
        bullet = re.match(r"(\*+)\s*(.*)", line)
        if not bullet:
            continue
        depth, body = len(bullet[1]), bullet[2]
        topics = {k: v for k, v in topics.items() if k < depth}
        links = re.findall(r"(?<!\[)\[(https?://\S+)\s+([^\]]+)\]", body)
        if not links:
            topics[depth] = plain(body)
            continue
        text = plain(re.sub(r"(?<!\[)\[https?://\S+\s+[^\]]+\]", "", body))
        events.append({
            "section": section,
            "topic": " > ".join(topics[k] for k in sorted(topics)),
            "summary": text,
            "sources": [{"name": plain(n).strip("() "), "url": u} for u, n in links],
        })
    return events


def fetch_day(d):
    page = f"Portal:Current_events/{d.year}_{d:%B}_{d.day}"
    url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({
        "action": "parse", "page": page, "prop": "wikitext",
        "format": "json", "formatversion": 2})
    data = json.loads(get(url))
    if "parse" not in data:
        return None
    return {"date": d.isoformat(),
            "from": f"https://en.wikipedia.org/wiki/{page}",
            "events": parse_events(data["parse"]["wikitext"])}


def cmd_fetch(a):
    OUT.mkdir(exist_ok=True)
    for d in missing(a.since, a.until):
        f = OUT / f"{d}.json"
        if f.exists():
            continue
        data = fetch_day(d)
        if not data or not data["events"]:
            print(f"{d}  no events found")
            continue
        f.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
        print(f"{d}  {len(data['events'])} events")
        time.sleep(1)


# --- coverage ---------------------------------------------------------------

def load_outlets():
    """Read the few fields we need from _data/outlets.yml without PyYAML."""
    outlets, cur = [], None
    for line in (ROOT / "_data" / "outlets.yml").read_text(encoding="utf-8").splitlines():
        m = re.match(r"(- |  )(id|name|domain|panel): \"?([^\"]+)\"?$", line)
        if m:
            if m[1] == "- ":
                cur = {}
                outlets.append(cur)
            cur[m[2]] = m[3]
    return outlets


def cmd_coverage(a):
    panel = [o for o in load_outlets() if o.get("panel")]
    end = a.date + dt.timedelta(a.days)
    hits = []
    for side in ("left", "center", "right"):  # one query per side: GDELT caps query length
        domains = " OR ".join(f"domainis:{o['domain']}" for o in panel if o["panel"] == side)
        url = "https://api.gdeltproject.org/api/v2/doc/doc?" + urllib.parse.urlencode({
            "query": f"{a.words} ({domains})", "mode": "artlist", "format": "json",
            "maxrecords": 100, "sort": "hybridrel",
            "startdatetime": f"{a.date:%Y%m%d}000000", "enddatetime": f"{end:%Y%m%d}000000"})
        try:
            raw = get(url, pause=15)
            hits += json.loads(raw, strict=False).get("articles", [])
        except urllib.error.HTTPError as e:
            sys.exit(f"GDELT refused the request ({e.code}). It limits heavy use: wait a few "
                     "minutes, or check the panel by web search instead.")
        except json.JSONDecodeError:
            sys.exit("GDELT said: " + raw.strip()[:300])
        time.sleep(6)  # GDELT allows one request every 5 seconds
    found = {}
    for h in hits:
        for o in panel:
            if h["domain"] == o["domain"] or h["domain"].endswith("." + o["domain"]):
                found.setdefault(o["id"], []).append(h)
    for side in ("left", "center", "right"):
        group = [o for o in panel if o["panel"] == side]
        print(f"\n{side.upper()}  {sum(o['id'] in found for o in group)}/{len(group)}")
        for o in group:
            print(f"  {o['id']}" + ("" if o["id"] in found else "  (not found, check by web search)"))
            for h in found.get(o["id"], [])[:3]:
                print(f"    {h['title']}\n    {h['url']}")


# --- validate ---------------------------------------------------------------

def check(path):
    text = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n(.*)", text, re.S)
    if not m:
        return ["no front matter"]
    fm, body = m[1], m[2]
    bad = []
    # Parse the front matter the way Jekyll will. A stray quote would keep the page from publishing.
    yaml = subprocess.run(["/usr/bin/ruby", "-ryaml", "-rdate", "-e",
                           "YAML.safe_load(STDIN.read, permitted_classes: [Date, Time])"],
                          input=fm, capture_output=True, text=True)
    if yaml.returncode:
        error = re.search(r"\(<unknown>\): (.*?) \(Psych", yaml.stderr)
        bad.append("broken front matter: " + (error[1] if error else yaml.stderr.strip()[:160]))

    def block(key):
        b = re.search(rf"^{key}:[ \t]*\n((?:[ \t]+.*\n?|- .*\n?)+)", fm + "\n", re.M)
        return b[1] if b else ""

    for key in ("title", "date", "categories", "excerpt"):
        if not re.search(rf"^{key}:", fm, re.M):
            bad.append(f"missing {key}")
    pictures = len(re.findall(r"^(?:image|art):", fm, re.M))  # a photo, or a picture drawn by article-art.js
    if pictures != 1:
        bad.append("missing image: or art:" if not pictures else "has both image: and art:, keep one")
    date = re.search(r"^date:\s*(\S+)", fm, re.M)
    if date and not path.name.startswith(date[1]):
        bad.append("filename date does not match date:")
    if "satire" in re.findall(r"[\w-]+", (re.search(r"^categories:(.*)", fm, re.M) or ["", ""])[1]):
        return bad

    if re.search(r"^retracted:\s*true", fm, re.M):
        return bad

    urls = re.findall(r"url:\s*\"?(https?://[^\s\"}]+)", block("sources"))
    if len({urllib.parse.urlparse(u).netloc for u in urls}) < 2:
        bad.append("needs sources: from at least 2 different sites")

    persp = block("perspectives")
    if not persp:
        bad.append("missing perspectives:")
    elif re.search(r"applicable:\s*false", persp):
        if not re.search(r"reason:\s*\S", persp):
            bad.append("perspectives not applicable, but no reason:")
    else:
        for side in ("left", "right"):
            if not re.search(rf"^\s+{side}:\s*\S", persp, re.M):
                bad.append(f"perspectives needs {side}:")
        ids = re.findall(r"outlet:\s*\"?([\w-]+)", block("coverage"))
        panel = {o["id"] for o in load_outlets() if o.get("panel")}
        if not ids and not re.search(r"^coverage_unchecked:\s*\S", fm, re.M):
            bad.append("missing coverage:")
        for i in ids:
            if i not in panel:
                bad.append(f"coverage: '{i}' is not a panel outlet")
    words = len(body.split())
    if not 500 <= words <= 1000:
        bad.append(f"body is {words} words, should be 500 to 1,000")
    return bad


def cmd_validate(a):
    files = [Path(f) for f in a.files]
    if not files:
        out = subprocess.run(["git", "status", "--porcelain", "-uall", "--", "_articles"],
                             cwd=ROOT, capture_output=True, text=True, check=True).stdout
        files = [ROOT / l[3:].strip('"') for l in out.splitlines() if l[0] in "?A"]
        # Renamed corrections of old articles look new to git. They are checked only if named.
        files = [f for f in files if "\nold_urls:" not in f.read_text(encoding="utf-8")]
    failed = 0
    for f in files:
        bad = check(f)
        failed += bool(bad)
        print(("FAIL  " if bad else "ok    ") + f.name)
        for b in bad:
            print("      - " + b)
    print(f"{len(files) - failed} of {len(files)} passed")
    sys.exit(1 if failed else 0)


def main():
    yesterday = dt.date.today() - dt.timedelta(1)
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("gaps", "fetch"):
        s = sub.add_parser(name)
        s.add_argument("--since", type=day, default=yesterday - dt.timedelta(60))
        s.add_argument("--until", type=day, default=yesterday)
    s = sub.add_parser("coverage")
    s.add_argument("date", type=day)
    s.add_argument("words")
    s.add_argument("--days", type=int, default=3)
    s = sub.add_parser("validate")
    s.add_argument("files", nargs="*")
    a = p.parse_args()
    if a.cmd == "gaps":
        days = missing(a.since, a.until)
        print(*days, sep="\n")
        print(f"{len(days)} missing days from {a.since} to {a.until}")
    else:
        {"fetch": cmd_fetch, "coverage": cmd_coverage, "validate": cmd_validate}[a.cmd](a)


if __name__ == "__main__":
    main()
