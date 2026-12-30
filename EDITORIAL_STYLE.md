# Editorial style

The rules for every Meta Currents article, whether a person or an AI drafts it. The
reader-facing version is `/pages/coverage-method/`. `python3 _scripts/backfill.py validate`
checks the parts a script can check.

## 1. Facts

- Write only from reporting you have opened and read. Link it under `sources:`, from at
  least two different sites.
- Never invent a person, quote, vote, number or event. No "plausible" analysts or officials.
- Attribute anything disputed or unconfirmed. If outlets conflict, say so.
- Say what is not yet known.
- Short quotes only, copied exactly, with the speaker and where they said it.
- Summarize in our own words. Do not follow another outlet's structure or phrasing.
- If you cannot source a story, skip it. An empty day is better than a made-up one.

## 2. Body text

- **500 to 1,000 words** for news and 400 to 700 for satire, with the most
  important fact first, in plain language. Reach the length with more reporting, never with padding or guesses.
- Neutral wording. Put loaded terms in quotes with the name of whoever used them.
- Keep left and right framing out of the body. It goes in `perspectives:`.
- Name mass attackers only when the name adds something, and do not repeat their manifestos.
- Look at the image before using it. Never put a stock photo of a recognizable person on a
  story they have nothing to do with.
- Opinion is not news. Satire goes in `satire` and is the only place invention is allowed.

## 3. Left and right coverage (`perspectives:`)

Decide first: **do left- and right-leaning outlets frame this story differently, or does
it turn on a US policy or party dispute?**

**Yes:** fill in `left`, `right` and, if there is any, `common_ground`.

- Read at least two pieces from each side before writing.
- Describe what outlets emphasize: "Breitbart led with the armed civilian". Do not write
  "conservatives think".
- Name outlets and link to them, using Markdown links.
- Give each side similar length and care. A reader on that side should find it fair.
- Use a side's news and its opinion pieces, and say which is which.
- If one side barely covered the story, say that. Do not guess at its view.

**No:** set `applicable: false` and give a specific `reason`. "Not political" is too vague.
Good: "This is an industrial accident in Serbia. US outlets on both sides reported the same
facts from wire services."

Do not use "not applicable" because the comparison is awkward or slow to research.

## 4. Coverage meter (`coverage:`)

- List every outlet from the 15-outlet panel that covered the story, with one link each.
  The panel is every entry with `panel:` in `_data/outlets.yml`.
- Check all 15, every time. Never add or drop one to change the result.
- Wire copy republished by an outlet counts as that outlet covering it.
- If the panel cannot be checked reliably, such as for a months-old story, leave out
  `coverage:` and set `coverage_unchecked: "why"`. A partial count would mislead.
- The site works out the label. Do not write one by hand.

## 5. Front matter

```yaml
---
layout: post-layout
title: "Headline"
date: 2026-12-13 12:00:00 -0500         # the day of the news
lastUpdated: 2026-12-14 12:00:00 -0500  # the day it was really written
backfilled: true                        # only if written after the day of the news
author: [MetaCurrents Staff]
categories: [articles, us, index, topic-tag]
image: https://...                      # from _data/image_bank.yml, fits the story, not used in the last 2 weeks
                                       # or, if no photo fits, a drawn map or chart: art: (see _includes/article-art.html)
excerpt: "One or two sentences."
perspectives:
  left: "What left-leaning outlets emphasize, with [links](https://...)."
  right: "What right-leaning outlets emphasize, with [links](https://...)."
  common_ground: "What both report."
coverage:
  - { outlet: fox-news, title: "Their headline", url: "https://..." }
sources:
  - { name: "NBC News", title: "Their headline", url: "https://..." }
---
```

When left and right do not apply, use this and leave out `coverage:`.

```yaml
perspectives:
  applicable: false
  reason: "Specific reason."
```

## 6. Corrections

When a published article had a fact wrong, fix the text, set `lastUpdated`, and add:

```yaml
correction:
  date: 2026-12-14
  was: "What the article said, including the old headline if it changed."
  now: "What is correct."
old_urls: [/articles/old-slug/]   # only if the file was renamed
```

If the event itself did not happen, retract instead: start the title with "Retracted:", set
`retracted: true`, and replace the text with a short explanation. Retracted articles keep
their address but drop out of listings and search.

It shows at the top of the article and in the log on `/pages/corrections/`.

## 7. Before publishing

1. `python3 _scripts/backfill.py validate` passes.
2. A person reads the article and opens its sources whenever possible. The ethics page says we do our best but
   that not every article is reviewed. Never claim that all of them are.
3. Older articles marked `unverified:` keep that label until every name, quote and number is confirmed or removed.
   Finding sources for the main event is not enough. The values are explained in `_includes/unverified-notice.html`.
   Reporting used to check them goes in `fact_check:`, not `sources:`, because the article was not based on it.
4. Keep the AI note on anything an AI helped draft. Never set `is_llm_generated: false` on it.
