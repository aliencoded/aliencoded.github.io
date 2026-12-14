# Scoring outlets issue by issue

How dots get onto `/pages/bias-by-issue/`. The point is evidence a reader can check, not our impression.

## Picking stories

- **News reports only.** No opinion, editorials, live blogs, video pages or fact-check columns.
- Pick the **events first**, then look for each outlet's report on them, so outlets are compared on the same
  news. Use 2 to 4 events per issue from the last six months.
  If an outlet skipped them, add its other reports on the issue in search order, and give those their own event name.
- Take stories in the order search returns them. Never choose or skip one because of how it reads.
- Wire copy (AP, Reuters, AFP, UPI) does not count for the outlet that republished it.
- The story must be **about the issue**. A report on Israeli coalition politics that never touches Gaza, or a
  shooting report that never touches gun law, is left out. Scoring it 0 would pull the outlet to the middle.
- Leave out legal blogs, columnists, analyst interviews and any piece that argues, for every outlet alike.
- You must have read the whole article. If it is cut off or blocked, skip it.

## Four marks per story

Each is **-1** (toward `low`), **0** (balanced, or does not apply) or **+1** (toward `high`). When unsure, 0.

| Mark | Question | Israel and Gaza | Gun policy | Official sources |
|---|---|---|---|---|
| `voices` | Who is quoted first and most? | -1 Israeli officials and supporters, +1 Palestinians and their supporters | -1 gun-rights voices, +1 gun-limit voices | -1 officials only or almost only, +1 mostly affected people, documents, independent experts |
| `scrutiny` | Whose claims are tested, and whose are passed along? | -1 only Palestinian claims are doubted, +1 only Israeli claims are doubted | -1 only gun-limit claims are doubted, +1 only gun-rights claims are doubted | -1 official claims passed along untested, +1 official claims checked against other evidence |
| `words` | In the outlet's own voice, not quotes: is the wording loaded? | as above | as above | -1 adopts official phrasing as its own, +1 uses its own plain terms or explains the official one |
| `context` | What background is given or missing? | -1 only Israeli losses or reasons, +1 only Palestinian losses or reasons | -1 only rights or self-defense context, +1 only harm or regulation context | -1 no background that would let a reader judge the claim, +1 past record or contrary evidence given |

A story's score is the average of its four marks. An outlet's dot is the average of its stories, and the bar is
one standard deviation either side. **No dot with fewer than 5 stories or only one event.**

A score says how a story was told. It does not say the story was wrong, and the middle is not "correct". If one
side of a dispute is simply right about a fact, reporting that is 0 for `scrutiny`, not a lean.

**"Officials" means the official line**, from either party and any government. Insiders who contradict it count as
independent voices.

**Charged labels count the same both ways.** In the outlet's own voice, "terrorist" for Hamas and "genocide" for
Israel's actions are each the preferred word of one side, whatever you think of them. Quoted or attributed, they are 0.

## File format

`_data/issue_scores/<issue>.json` is a list of stories:

```json
{"outlet": "fox-news", "event": "short name of the event", "date": "2026-12-11", "title": "Their headline",
 "url": "https://...", "voices": -1, "scrutiny": 0, "words": 0, "context": -1,
 "note": "Why, in under 30 words, pointing at something a reader can find in the article."}
```

`outlet` is an id from `_data/outlets.yml`.

## Checking ourselves

Every story gets a second score from a scorer who cannot see the first marks:

1. `python3 _scripts/issue_scores.py blind <issue> <file>` writes the stories in random order without marks.
2. The second scorer returns the same stories with the four marks plus `kind` (`news`, `analysis` or `opinion`),
   `on_issue` (true or false) and `read` (`full`, `partial` or `failed`).
3. `python3 _scripts/issue_scores.py merge <issue> <file>` stores those marks under `second`. It sets `left_out`
   on stories that are not news, not about the issue or could not be read.

A story's score is the average of both scorers, and the page reports how often they agreed. Both scorers are AI, so
they can share a blind spot. A person should also score some blind before any big launch.
