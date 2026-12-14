#!/usr/bin/env python3
"""Second scoring for the bias pages. Rules: ISSUE_SCORING.md.

  issue_scores.py blind <issue> <out.json>      stories in random order, without marks, for a second scorer
  issue_scores.py merge <issue> <second.json>   store the second marks and leave out stories that do not count
"""
import json
import random
import sys
from pathlib import Path

MARKS = ("voices", "scrutiny", "words", "context")
DIR = Path(__file__).resolve().parent.parent / "_data" / "issue_scores"


def reason_to_leave_out(s):
    if s.get("read", "full") == "failed":
        return "the second scorer could not read it"
    if s.get("kind", "news") != "news":
        return "not a news report"
    if s.get("on_issue") is False:
        return "not really about this issue"
    return None


def main():
    if len(sys.argv) != 4 or sys.argv[1] not in ("blind", "merge"):
        sys.exit(__doc__)
    cmd, issue, path = sys.argv[1:]
    file = DIR / f"{issue}.json"
    stories = json.loads(file.read_text())
    if cmd == "blind":
        # Stories with a second score, or already left out, are done.
        todo = [{k: s[k] for k in ("outlet", "event", "date", "title", "url")} 
                for s in stories if "second" not in s and "left_out" not in s]
        random.shuffle(todo)
        Path(path).write_text(json.dumps(todo, indent=1, ensure_ascii=False))
        print(len(todo), "stories to score")
        return
    second = {s["url"]: s for s in json.loads(Path(path).read_text())}
    unknown = set(second) - {s["url"] for s in stories}
    if unknown:
        sys.exit(f"Not in {file.name}: {sorted(unknown)}")
    for s in stories:
        x = second.get(s["url"])
        if not x:
            continue
        why = reason_to_leave_out(x)
        if why:
            s["left_out"] = why
            s.pop("second", None)
            continue
        assert all(x[m] in (-1, 0, 1) for m in MARKS), x["url"]
        s.pop("left_out", None)
        s["second"] = {m: x[m] for m in MARKS}
    file.write_text(json.dumps(stories, indent=1, ensure_ascii=False) + "\n")
    print(f"{issue}: {sum('left_out' not in s for s in stories)} kept, {sum('left_out' in s for s in stories)} left out, "
          f"{sum('second' not in s and 'left_out' not in s for s in stories)} still need a second score")


main()
