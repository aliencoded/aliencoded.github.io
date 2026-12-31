---
description: Write sourced articles for days that have none
---

Fill in missing days with articles (500–1,000 words) based on real, linked reporting.

Request: `$ARGUMENTS` (dates, a range, or a count per day). With no dates, do the **7 most
recent** missing days. Default to **3 articles per day**. Do not commit or push.

1. Read `EDITORIAL_STYLE.md`. It overrides anything that conflicts with it, including the
   style of older articles.
2. `python3 _scripts/backfill.py gaps`, then `fetch`, with `--since` and `--until` if dates
   were given. Each day's events are saved to `_backfill/<date>.json`.
3. For each day choose stories that matter most and mix sections. Include at least one US
   policy or politics story when the day has one. The events list is thin on US politics,
   so also search the web for that date.
4. For each story, open the linked reporting and read it. The event summary is only a lead.
   If the pages will not open, find other reporting or choose another story.
5. Decide whether left and right framing applies. If it does, check all 15 panel outlets:
   `python3 _scripts/backfill.py coverage <date> "two or three key words"`. Then search the
   web for each outlet it did not find. The event's Wikipedia article is also a good list
   of links. Run these checks one at a time, because GDELT limits requests.
6. Write `_articles/<date>-<slug>.md`. Set `date` to the day of the news, `lastUpdated` to
   today, and `backfilled: true`. Do not mention anything that happened after `date`
   unless the text says when it happened.
7. Use images that fit the story and have not been used within two weeks of its date. Start with
   `_data/image_bank.yml`. If nothing fits, find a free Unsplash photo, look at it, and add it there.
   Confirm each returns HTTP 200.
8. The newest article by `date` always leads the home page. On the newest day, give the strongest
   story the latest time. Don't write `featured:`, which no longer does anything.
9. Run `python3 _scripts/backfill.py validate` and fix every failure.
10. Report a table of date, headline, section and meter result or "not applicable", plus any
    day or story you skipped and why. Remind the user to read each one before publishing.

Work through a long range one week at a time and stop for review after each week.
