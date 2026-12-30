# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Open work (handoff from the December 30, 2026 cloud session)

That session added 355 backfilled articles (June 19 to December 30, 2026) and the drawn pictures described under "Drawn pictures (`art:`)". Delete each item here once it is done.

1. **Turn on link previews.** The cloud session was not allowed to change workflow files. Copy `_scripts/jekyll-workflow-with-previews.yml` over `.github/workflows/jekyll.yml`, delete the copy in `_scripts/`, commit and push. First check that the workflow has not changed in the meantime: the only difference should be the added "Make link-preview pictures" step. After the deploy, look at the `og:image` of an article that uses `art:`; it should point to `/assets/previews/`, not the logo.
2. **Write 16 left/right comparisons.** Find them with `grep -l '^# DRAFT' _articles/*.md`. Follow `EDITORIAL_STYLE.md`, then remove the `# DRAFT` lines. They are comments only and do not stop an article from being published.
3. **Fill December 25 and 26, 2026,** which have no story. The owner may have finished drafts on their Mac: Home Alone 2 and the Christmas message (Dec 25), the Fed (Dec 26), plus one more each for Dec 24 (Wall Street Journal correction) and Dec 28 (Rubio's calls to Congress). Ask where they are.
4. **Owner's review.** The owner is still reading through the backfilled articles, using a private checklist, `REVIEW.md`. It is gitignored because this repository is public: never commit it or copy its notes here.
5. **Coverage counts.** Articles marked `coverage_unchecked:` have none, because the news index (GDELT) did not respond. Try again with `_scripts/backfill.py`.
6. **Older articles.** Those from March 30 to May 12, 2026 need a source check. Ask the owner how to handle them before changing any.

Rules the owner set: photos are Unsplash embeds only, never downloaded or stored. Do not ask for an Unsplash API key. Write one to three stories a day, depending on how heavy the news was.

## Project

**Meta Currents** — a Jekyll-based news/content site deployed to `metacurrents.com` (see `CNAME`). Jekyll 4.4.x with **no theme gem** — the original minima theme has been fully forked into local `_sass/meta-currents/` partials. Deployed via GitHub Actions on push to `master`.

## Commands

- `bundle install` — first-time gem install (regenerates `Gemfile.lock`, not committed).
- `bundle exec jekyll serve` — local dev server at http://localhost:4000. Watches for changes (but `_config.yml` changes require a server restart).
- `bundle exec jekyll serve --drafts` — include items in `_drafts/`.
- `bundle exec jekyll build` — build into `_site/` (gitignored).
- `JEKYLL_ENV=production bundle exec jekyll build` — production build (enables Disqus + GA when configured).
- `python3 _scripts/rename-articles.py` — bulk-rename files in `_articles/` and `_videos/` to `YYYY-MM-DD-slugified-title.md` based on their `date` and `title` front matter. Run after adding/editing articles to normalize filenames.

**Ruby version:** `.ruby-version` pins `3.3.6` (matches CI). Newer (3.4) also builds fine. **Do not downgrade to 3.1** — see "Deployment / known CI gotchas" below.

## Deployment

`.github/workflows/jekyll.yml` builds on push to **`master`** (not `main`) using Ruby 3.3 + `JEKYLL_ENV=production`, uploads the `_site/` artifact, and deploys to GitHub Pages. The `metacurrents.com` CNAME is committed at the repo root.

### Known CI gotchas (sass-embedded native build)

The SCSS in `_sass/meta-currents/_variables.scss` uses modern Dart Sass module syntax (`@use "sass:color"`, `color.scale(...)`), which **requires `sass-embedded`** (cannot fall back to `sassc`/libsass — those are stuck on legacy Sass spec). This has bitten CI twice:

1. **Bundler platform mismatch.** `sass-embedded` ships precompiled gems only for specific Linux libc variants (`x86_64-linux-gnu`, `-musl`, `-android`) — there is no generic `x86_64-linux` gem. Old bundler resolves to the generic `ruby` platform and triggers a source build. Fix: `Gemfile.lock` is **committed** (not gitignored) and includes `x86_64-linux-gnu` in its `PLATFORMS` list (`bundle lock --add-platform x86_64-linux-gnu`). The workflow also pins `bundler: latest` in `setup-ruby`.
2. **Source-build fallback fails on Ruby 3.1.** If a source build does happen, `sass-embedded`'s build script calls `JSON::Fragment`, which only exists in the JSON gem shipped with Ruby 3.2+. Ruby 3.1 → `NameError: uninitialized constant JSON::Fragment`. This is why CI is now on Ruby 3.3.

**If you change SCSS, Ruby version, or `Gemfile.lock`:** run `bundle install` locally, verify `Gemfile.lock` still has `x86_64-linux-gnu` under `PLATFORMS` and a `sass-embedded (X.Y.Z-x86_64-linux-gnu)` line. Don't re-add `Gemfile.lock` to `.gitignore`.

## Architecture

### Four content collections (defined in `_config.yml`)

| Collection | Folder | Purpose | Default layout |
|---|---|---|---|
| `articles` | `_articles/` | News articles — the primary content type (~100 files) | `post-layout` |
| `pages` | `_pages/` | Top-level site pages (sections, about, sponsors). Output to `/pages/:title/`. | `page-card-grid-layout` or `page-layout` |
| `people` | `_people/` | Biographical pages rendered as event timelines | `person` |
| `videos` | `_videos/` | YouTube video pages with embed | `video` |

All four have `output: true`. Note `site.posts` is unused — `_posts/` and `_drafts/` contain legacy stubs.

### Routing model

- **Section pages** (`_pages/global.markdown`, `tech.markdown`, `business.markdown`, etc.) use `layout: page-card-grid-layout`, declare a `content-category`, and live at `/pages/<name>/`.
- The **home page** is `/index.markdown` at the repo root, also using `page-card-grid-layout` with `content-category: index`. There is a near-duplicate at `_pages/index.markdown` — this one is effectively dead (it'd resolve to `/pages/meta-currents/`). Treat the root file as the source of truth and leave the duplicate alone unless cleaning up.
- **Nav** is a row of menus beside the logo, centred together (News, Topics, Videos, Media Bias, About) defined in `_data/nav.yml`. The header and footer both render from that file, so add or reorder items there. A group with `items` is a dropdown, and a group with only a `url` (Videos) is a plain link. Behavior is in `assets/js/nav-menu.js`, styles in `_sass/meta-currents/_nav.scss`.
- `navGroup: section` in page front matter no longer drives the menu, but **keep it**: `post-tags.html` and `tag_pages.rb` use it to tell sections from topic tags.

### How section pages filter content

`page-card-grid-layout.html` does:
```liquid
{% assign posts_filtered = site.articles
   | where_exp:"post","post.categories contains page.content-category"
   | sort: "date" | reverse %}
```
So an article appears on a section page when its `categories:` list contains that section's `content-category` value. Each article should include `articles` (for the All Articles page) plus its section(s).

The **home page** is different — it uses `_layouts/home.html` and shows ALL articles sorted by date desc, regardless of category. The legacy `index` category tag is no longer required (the `_pages/index.markdown` filter page that used it is dead, with `nav: false`).

`people-card-grid-layout.html` is the equivalent for `site.people` (no category filter — shows all people).

### `categories` is overloaded — it's both section-tags AND topic-tags

Articles use `categories` for **two distinct purposes** that aren't currently distinguished:
- **Section assignment** (has a corresponding `_pages/` filter page): `global`, `geopolitics`, `business`, `tech`, `us`, `satire`.
- **Magic flags**: `articles` (show on All Articles), `index` (show on home).
- **Topic-tags** (no filter page, never rendered): `middle-east`, `ai`, `finance`, `asia`, `europe`, `law`, `trade`, `politics`, `economy`, `international-relations`, `aviation`, `cybersecurity`, etc.

There's also inconsistent casing/punctuation in the corpus (`Asia` vs `asia`, `Middle East` vs `middle-east`, `US` vs `us`, `United States` vs `us`). When editing or adding articles, prefer the lowercase-hyphenated form. A future cleanup is to move topic-tags into Jekyll's built-in `tags:` and reserve `categories` for sections.

### Layouts cheat sheet

| Layout | Used by | What it does |
|---|---|---|
| `default` | wraps everything | Header (logo + dropdown menus, then utility row with clock, search and theme toggle), footer; loads `assets/js/clock.js` and `assets/js/load-more.js` |
| `home` | root `index.markdown` | Hero card on top (featured or newest article) + paged grid of the rest |
| `page-card-grid-layout` | section pages | Card grid filtered by `content-category`, wrapped in load-more |
| `people-card-grid-layout` | people page | Card grid over `site.people`, sorted by date desc |
| `page-layout` | about, sponsors | Plain content page |
| `post-layout` | individual articles | Title, date + time-ago, author, category badges, hero image with watermark, content, optional LLM-generated note (suppress with `is_llm_generated: false` in front matter) |
| `person` | individual people | Renders `events:` array from front matter as a vertical timeline |
| `video-list` | `_pages/youtube.md` | Grid of all videos with YouTube thumbnails |
| `video` | individual videos | YouTube embed + description + tags |
| `home-layout` | nothing | Old minima-style home — dead, do not use |

### Left/right coverage and media bias

Rules for writing articles are in `EDITORIAL_STYLE.md`. **Read it before writing or editing any article.**

- `_data/outlets.yml`: every outlet, its lean, its social links, and the 15-outlet `panel` (5 left, 5 center, 5 right). `_data/leans.yml` defines the five labels.
- Article front matter: `perspectives` (left/right/common_ground, or `applicable: false` + `reason`), `coverage` (panel outlets that ran the story), `sources`.
- `_plugins/coverage_meter.rb` turns `coverage` into `page.meter`. `_includes/perspectives.html` renders it on articles, and `article-card.html` shows the label. Articles with no `perspectives` show "Not assessed".
- Pages: `/pages/media-bias/` (chart), `/pages/outlets/` (search, `assets/js/outlets.js`), `/pages/coverage-method/` (how the meter works).

### Bias by issue

Rules for scoring are in `ISSUE_SCORING.md`. **Read it before adding or changing any score.**

- `_data/issues.yml`: the issues and the two ends of each scale. `_data/issue_scores/<issue>.json`: one entry per outlet news story, with four marks from the first scorer, the blind second scorer's marks under `second`, and `left_out` on stories that do not count.
- `_plugins/issue_scores.rb` averages the marks into `site.data.issue_views`, `fingerprints` and `issue_checks`. An outlet gets no dot with fewer than 5 stories or only one event.
- Pages: `/pages/bias-by-issue/` (outlets on each issue), `/pages/hot-issues/` (current contested articles, plus how outlets told the same event), and "How it leans by issue" on `/pages/outlets/` cards.
- `_scripts/issue_scores.py blind|merge` runs the second scoring.

### Corrections

`correction:` (date, was, now) in article front matter shows a notice on the article and adds it to the log on `/pages/corrections/`. `old_urls:` on a renamed article creates redirects (`_plugins/old_urls.rb`).

### Backfilling missing days

`/backfill` writes articles from real reporting. `_scripts/backfill.py` finds gaps, fetches each day's events from Wikipedia's Current Events portal into `_backfill/` (gitignored), checks panel coverage with GDELT, and validates drafts. `_scripts/backfill_brief.md` is retired because it told agents to invent news.

### Hero card

`_includes/hero-card.html` renders a featured article in a two-column layout (image left, content right; stacked on mobile). The `home` layout picks the hero with this precedence:
1. First article that has `featured: true` in front matter (sorted by date desc among featured).
2. Otherwise, the most recent article overall.

To promote an article to the hero slot, add `featured: true` to its front matter. The hero is excluded from the "Latest" grid below it so it doesn't appear twice.

### Drawn pictures (`art:`)

An article with no fitting photo can set `art:` instead of `image:`. `assets/js/article-art.js` then draws a map, seat chart, bars, timeline or key number in the reader's browser; nothing is saved. The settings are listed in `_includes/article-art.html`, and every number must come from the article. Colors are in `_sass/meta-currents/_article-art.scss`.

Social networks do not run scripts, so `_scripts/make-preview-images.js` is meant to run after the Jekyll build in the deploy workflow (see **Open work**, item 1: that step still has to be added). It photographs each drawing into `_site/assets/previews/` and points that page's `og:image` at it. If it fails, those pages keep the logo as their preview.

### Card hover effect

Card images darken on hover via `filter: brightness(0.75)` with a 0.25s ease transition. Applied to `.card img` (article cards on home + section pages), `.hero-card__image img` (composed with the existing 1.02× scale zoom), and `.video-card img` (inline-styled in `_layouts/video-list.html`). Only the image dims — text, excerpts, and meta are untouched, and the effect never applies to images inside the article body (`post-layout.html` images aren't in a `.card` ancestor). To dial the intensity, adjust the single `0.75` value in three places: two in `_sass/meta-currents/_cards-custom.scss` and one in `_layouts/video-list.html`.

### Load-more pattern

Card grids on `home` and `page-card-grid-layout` are wrapped in `.cards-with-loadmore`, which contains a `.cards-container[data-page-size="N"]` plus a `.load-more-btn`. `assets/js/load-more.js` (loaded by `default.html` with `defer`) hides cards past the page size with a `.card--hidden` class, and reveals the next batch on button click. No plugin required — pure client-side, all cards still in the rendered HTML so SEO/links are preserved. Page size is 12, rounded up to fill the last row at the current column count.

### Reading progress bar

`post-layout.html` renders a `<div class="reading-progress">` at the top of the page; `assets/js/reading-progress.js` updates its width on scroll proportional to how far into `.post-content` the reader has scrolled. Only present on article pages (the div isn't in other layouts).

### Tags & section pills

Articles' `categories` field is rendered as colored pills below the title (via `_includes/post-tags.html`). Each pill is clickable:
- **Section pill** (filled navy): the category slug matches a `_pages/` page with `navGroup: section`. Links to `/pages/<slug>/`.
- **Topic pill** (outlined slate): everything else. Links to `/tags/<slug>/`.
- **Filtered out**: the generic `articles` and `index` flags don't render.

The `/tags/<slug>/` pages are auto-generated at build time by `_plugins/tag_pages.rb`. The plugin enumerates unique non-section, non-generic categories across all articles and emits one page per unique slug, rendered through `_layouts/tag.html`. Adding a new tag = just put it in an article's `categories`; next build creates the page.

**Heads-up on data quality:** the corpus has case/format inconsistencies (e.g. `"middle-east"` AND `"Middle East"`, `"asia"` AND `"Asia"`). Each variant gets its own tag page because Liquid's `contains` and the plugin's matching are case-sensitive. A future normalization pass on `_articles/*.md` `categories:` fields (lowercase + hyphenate) would collapse those duplicates.

**Requires GitHub Actions deployment** — the plugin won't run on the legacy "Pages auto-build" path. The repo already uses Actions, so this is fine.

### Search

Adaptive client-side search.
- `/search.json` is generated at build time from `search.json` (Liquid template at repo root). Each entry has `title`, `url`, `date`, `excerpt`, `categories`.
- `_includes/search-modal.html` provides the overlay/dialog markup; pulled into `default.html` once.
- The trigger button (`.search-trigger`) sits in the header utility row next to the clock; clicking it opens the modal. `Cmd/Ctrl + K` also opens it. `Esc` or click-outside closes.
- `assets/js/search.js` fetches `/search.json` lazily on first open, seeds the modal with the 5 most recent articles, and filters live (title + excerpt + categories, case-insensitive substring) as the user types. Max 20 results displayed.
- Styling lives in `_sass/meta-currents/_search.scss`.

### SEO & feeds

- `jekyll-feed` → `/feed.xml`
- `jekyll-sitemap` → `/sitemap.xml` (automatic)
- `jekyll-seo-tag` → canonical, OpenGraph, Twitter card meta in `<head>`
- `url: https://metacurrents.com` is set in `_config.yml` for canonical URL generation.

### Sass

`assets/main.scss` imports `_sass/meta-currents.scss`, which imports the partials under `_sass/meta-currents/`:
- `_variables.scss` — brand palette (`$brand-color: #0b2c4e` navy), typography, spacing.
- `_base.scss` / `_layout.scss` / `_syntax-highlighting.scss` — inherited from minima, renamed namespace.
- Custom additions: `_cards-custom.scss`, `_search.scss`, `_site-logo.scss`, `_sponsors.scss`, `_people-timeline.scss`, `_youtube.scss`.

`$content-width: 800px` constrains `.wrapper`. Layouts or pages with `wide: true` in front matter get `.wrapper--wide` (`$wide-width: 1720px`), as do the header and footer. Wide card grids use 3 columns from 900px, 4 from 1200px and 5 from 1600px. Every second column is lowered by `$card-stagger`, set per column count so cards never overlap.

### Logo & branding

The brand mark is a wave graphic above a two-tone "metacurrents" wordmark. Transparent versions live in `assets/images/`: `meta-currents-logo.png` for light backgrounds and `meta-currents-logo-dark.png`, with light lettering, for dark ones. `_scripts/make-logos.py` makes both from `meta-currents-icon-large.jpeg`. The header and About page load both and show one by theme, using `.logo-for-light` and `.logo-for-dark` in `_site-logo.scss`. The footer is always navy, so it uses the dark version. The JPEGs are still used for the `apple-touch-icon` and for search engines (`logo:` in `_config.yml`), where transparency is not wanted.

An attempt to trace the icon into inline SVG was abandoned — the wave geometry didn't match cleanly enough. If you ever want a crisp scalable masthead, the right next step is exporting a clean SVG from the original design source (Illustrator/Figma/etc.), not having Claude trace it from the raster.

### Embeds & third-party

- `_includes/youtube.html` — privacy-flag YouTube iframe (used by `video` layout and reusable in articles).
- `_includes/stock-ticker.html`, `stock-widget.html` — TradingView mini-widgets (QQQ, SPY, BTC).
- `assets/js/clock.js` — live NY-time clock in the header.
- `_includes/google-analytics.html`, `disqus_comments.html` — only fire when `JEKYLL_ENV=production` AND the corresponding key is set in `_config.yml` (neither is configured yet).

## Things to know before editing

- **`future: true`** in `_config.yml` — articles with future dates are published immediately, not held back. (Most articles in the repo are dated 2026.)
- **Editing an article's title:** rerun `_scripts/rename-articles.py` so the filename slug stays in sync with the title.
- **Adding a new section:** create `_pages/<name>.markdown` with `layout: page-card-grid-layout`, `permalink: /pages/<name>/`, `navGroup: section`, `content-category: <name>`, and add it to `_data/nav.yml`. Then add `<name>` to the `categories` of every article that belongs there.
- **`_pages/index.markdown` is a dead duplicate** of root `index.markdown` — kept on disk with `nav: false` so it doesn't appear in the nav. Safe to delete entirely.
- **Categories are case-sensitive** in Liquid's `contains` filter. Mixed-case categories like `Asia` won't match a section filter looking for `asia`.
