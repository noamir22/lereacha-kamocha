# BUILD REPORT — Hebrew RTL informational site

Project folder: `C:\Users\noamir\Projects\hebrew-rtl-site`
Spec: `Agent_Instructions_v2.md` (v2)
Build date: 2027-01-01 (all versions, action SHAs and Pages CMS documentation verified on that date)
Local environment: Windows 11, Node `v24.12.0`, npm `11.6.2`, Chrome `159.0.8154.113`, git `2.45.1`
Local git: branch `main`, no remote, nothing pushed. First commit `00047c1` (110 files; this report is a follow-up commit).

**Status in one paragraph.** Everything that can be built and verified locally was built and verified: 3 local test suites pass in full (acceptance 23/23, Pages CMS configuration 11/11, browser e2e 15/15), both base-path builds (`/` and `/test-repo/`) are clean and pass the `dist/` crawl, and `npm ci && npm run build` was run from the lockfile. **Nothing that needs a real GitHub repository / GitHub Pages / Pages CMS account was run**: there was no repository, no remote, no deployment, no invitations, and no real deploy. Those items are listed explicitly under "NOT RUN" and as owner actions.

---

## 1. What was delivered

| Area | Files |
| --- | --- |
| Site (Astro 7 static, Content Layer API, Tailwind v4 CSS-first, self-hosted Heebo) | `astro.config.mjs`, `src/content.config.ts`, `src/layouts/BaseLayout.astro`, `src/pages/{index,contact,404,[...path]}.astro`, `src/components/{Header,NavTree,Footer,Breadcrumbs,PageCard}.astro`, `src/styles/global.css` |
| Markdown pipeline (one processor: sanitise + base-prefix) | `src/lib/markdown.mjs`, `src/lib/base.mjs`, `src/lib/routes.mjs` |
| Schema tolerance + tree/routing | `src/lib/tolerant.mjs`, `src/lib/tree.ts`, `src/lib/site.ts`, `src/lib/format.ts`, `src/integrations/route-guard.mjs` |
| Build guards | `scripts/check-content.mjs` (duplicate/reserved routes), `scripts/crawl-dist.mjs` (postbuild crawl of `dist/`), `scripts/clean-dist.mjs` (prebuild cleanup) |
| Pages CMS config (Hebrew UI) | `.pages.yml` |
| CI/CD (written, never executed) | `.github/workflows/deploy.yml`, `.github/dependabot.yml` |
| Seed content (clearly marked Hebrew placeholders) | `src/content/pages/**` (14 Markdown files: 13 published page files + 1 draft; the category `מידע` exists only as a folder holding two child pages). Gives 14 content routes + home + contact + 404 = 17 HTML files. Also `src/content/site/{settings,home,contact}.md`, `public/uploads/*` (7 placeholder images), `public/favicon.svg` |
| Tests | `tests/run-acceptance.mjs` + `tests/harness.mjs` (23 tests), `tests/pages-config.test.mjs` (11 tests), `tests/e2e.mjs` (15 Playwright tests), `tests/fixtures/**` |
| Phase-0 spikes and outputs | `spikes/phase0/**` |
| Editor / owner / developer guide | `README.md` (Hebrew, 430 lines) |
| Lockfile | `package-lock.json` |

Seed tree as built: `/` home, `/contact/`, `/אודות/` → `/אודות/צוות/`, `/אודות/היסטוריה/`, `/תוכניות/` → `/תוכניות/חוגים/` → `/תוכניות/חוגים/צילום/` (depth 3), `/תוכניות/סיורים/`, `/חדשות/` → `/חדשות/פתיחת-שנת-הלימודים/`, `/חדשות/קייטנת-הקיץ/`, `/שאלות-נפוצות/`, `/מידע/` (folder without `index.md` → generated folder page) → `/מידע/שעות-פתיחה/`, `/מידע/הגעה/`; draft `/טיוטה-לדוגמה/` (never in `dist/`); `/404.html`.

---

## 2. Versions pinned

All direct dependencies are **exact versions** (no `^`/`~`); `package-lock.json` locks transitive dependencies. `package.json` sets `"engines": { "node": ">=24" }`, `"type": "module"`; the workflow uses Node 24.

| Package | Version | Role |
| --- | --- | --- |
| `astro` | **7.5.2** | static build, Content Layer (`glob()` loader, `render()` from `astro:content`, `z` from `astro/zod`) |
| `@astrojs/markdown-remark` | **7.4.0** | `unified()` processor (rehype plugins) |
| `@astrojs/sitemap` | **3.7.8** | sitemap |
| `tailwindcss` | **4.3.5** | Tailwind v4, CSS-first (`@import "tailwindcss";`) |
| `@tailwindcss/vite` | **4.3.5** | Vite plugin (in `vite.plugins`) |
| `@tailwindcss/typography` | **0.5.20** | `@plugin "@tailwindcss/typography";` for `.prose` |
| `@fontsource/heebo` | **6.0.1** | self-hosted Hebrew font, weights 400/500/700 (no Google Fonts) |
| `rehype-raw` | **7.0.0** | parse raw HTML into the tree before sanitising |
| `rehype-sanitize` | **6.0.0** | allow-list sanitisation |
| `unist-util-visit` | **5.2.0** | AST walker used by the custom rehype plugins |
| `github-slugger` | **2.0.0** | URL segment slugs |
| `yaml` | **2.9.1** | reading `.pages.yml` / frontmatter (tests) |
| `playwright` (dev) | **1.66.1** | browser tests against the locally installed Chrome/Edge (`channel: 'chrome'`, Edge fallback); no browser download |

Transitive versions of note (locked): `zod 4.6.7`, `vite 8.4.6`, `sharp 0.35.6`.

`npm ci` was run in the project folder from `package-lock.json`: exit 0, "added 341 packages" (12 s).

### GitHub Actions (pinned by full commit SHA with a version comment; resolved with `git ls-remote` on 2027-01-01)

| Action | Tag | Full SHA |
| --- | --- | --- |
| `actions/checkout` | v7.0.1 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| `actions/configure-pages` | v6.0.0 | `45bfe0192ca1faeb007ade9deae92b16b8254a0d` |
| `actions/setup-node` | v7.2.0 | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| `actions/upload-pages-artifact` | v5.0.1 | `184611a949513b20f61dfa428290541c8711cfdf` |
| `actions/deploy-pages` | v5.0.1 | `368f82528645a54fb793d4d04e342629a3f51346` |
| `actions/github-script` | v9.0.0 | `3a2844b7e9c422d3c10d287c895573f7108da1b3` |

Workflow layout (`.github/workflows/deploy.yml`, not executed): triggers `push` to `main` and `workflow_dispatch`; `concurrency: { group: pages, cancel-in-progress: false }`; top-level permission `contents: read`; jobs:
- `build` (`contents: read`): checkout → `configure-pages` (id `pages`) → `setup-node` (Node 24, npm cache) → `npm ci` → `npm run build` with `SITE_URL=${{ steps.pages.outputs.origin }}` and `BASE_PATH=${{ steps.pages.outputs.base_path }}` → `upload-pages-artifact` with `path: dist`.
- `deploy` (`pages: write`, `id-token: write`, `environment: github-pages`, `needs: build`): `deploy-pages`.
- `notify-failure` (`issues: write` only, `needs: [build, deploy]`, `if: failure()`): `github-script` that opens — or appends a comment to an already open — issue labelled `publish-failure`, mentioning `vars.SITE_OWNER` (fallback: repository owner) with a link to the failed run and the outcome of each job.

`.github/dependabot.yml`: weekly npm and `github-actions` update PRs.

### Pages CMS reference check (2027-01-01)

`.pages.yml` was written against the current Pages CMS docs (`pagescms.org/docs/reference/` plus the fields/collections/media/settings pages). Confirmed keys used: `media.{label,input,output,rename,extensions,maxsize}`; `settings.content.merge`, `settings.commit.identity`; collection `path`, `subfolders`, `filename: '{primary}/index.md'`, `view: { layout: tree, checkChildren: true, node: { filename: index.md } }`; `operations: { delete: false }` on fixed files; rich-text `options: { rename, extensions, maxsize, html: { embeds: false } }`; field `description` for inline help; `options.maxlength`. Notices: the **hosted Pages CMS editor was never actually opened** (no GitHub repo/account), so this is documentation-verified, not UI-verified.

---

## 3. Phase-0 spikes — results

All spike scripts and outputs are in `spikes/phase0/`.

### 3.1 Hebrew slug behaviour (`slug-test.mjs`, `src/lib/routes.mjs`) — PASS

`github-slugger 2.0.0` is applied per path segment. Measured behaviour:

| Input | Result |
| --- | --- |
| `ג'ון` (ASCII apostrophe) | `גון` |
| `צה"ל` / `צה״ל` (ASCII quote or Hebrew gershayim) | `צהל` |
| `מחלקת ילדים וג'ון` | `מחלקת-ילדים-וגון` |
| `מה חדש? 2027!` | `מה-חדש-2027` |
| `Hello World` | `hello-world` |
| `  spaces  ` | trimmed |
| `favicon.svg` | `faviconsvg` (dots removed) |

Consequences: URLs are derived **only from file/folder names**, never from the `title` field (editing a title never changes a URL); no editor-facing slug field exists; because dots are stripped, a dotted public asset (`favicon.svg`) can never collide with a page route; scanned routes are checked by `check-content.mjs` anyway.

### 3.2 Markdown pipeline — one pipeline does base-prefixing **and** sanitising (`markdown-test.mjs`, outputs `markdown-test.out.html`, `markdown-test-base-slash.out.html`; default-processor control `markdown-default-test.mjs`) — PASS

Key findings that shaped production code:
- Astro 7's default Markdown processor (**Sätteri**) does **not** run rehype plugins (confirmed with `markdown-default-test.mjs`). The project therefore sets `markdown.processor: unified()` from `@astrojs/markdown-remark 7.4.0` (no deprecated top-level `remarkPlugins`/`rehypePlugins`).
- Astro appends **its own** `rehype-raw` **after** user rehype plugins. If our first plugin were `rehype-sanitize`, raw HTML would still be unparsed text at that point and would be passed through to Astro's `rehype-raw` afterwards, unsanitised. Therefore the pipeline starts with **`rehypeRaw`** itself.
- Verified output for the production plugin order (`rehypeRaw` → `rehypeDropDangerous` → `rehypeSanitize` → `rehypeDemoteH1` → `rehypeBaseUrls` → `rehypeExternalLinks`):
  - `<script>`, `<iframe>`, `<svg>`, `<form>`, `<style>`, `<noscript>` are removed **with their content** (`rehypeDropDangerous` drops them before sanitising);
  - event-handler attributes (`onerror`, `onclick`, …) and `style` attributes are stripped; `<b>`, `<div>`, `<details><summary>` are kept;
  - `javascript:` and `data:` URLs are removed from `href`/`src` (the `javascript:` link becomes a bare `<a>text</a>`); allow-listed protocols are `href: http, https, mailto, tel`, `src: http, https`;
  - raw `<img src="/uploads/x">` is rewritten with the base **and** sanitised; Markdown images/links get the base too; `loading="lazy" decoding="async"` is added to images; external links get `rel="noopener noreferrer"`; relative `./…` links are untouched;
  - a block-level injection that is dropped leaves an empty `<p></p>` behind — harmless, and asserted around in tests.
- Hebrew link destinations in Markdown are **percent-encoded** in `href` by the Markdown renderer (e.g. `/אודות/צוות/` → `/אודות/צוות/` encoded); this works in browsers and in the crawl (the crawl decodes before checking on disk). Documented in README §3.7.

The throwaway spike site (`spikes/phase0/site`, verified by `verify-spike-site.mjs`) passed 8/8 checks (prefixing + sanitising together, in both base `/` and `/test-repo/`).

### 3.3 Schema tolerance (`schema-test.mjs`, output `schema-test.out.txt`) — PASS

Zod 4 (`zod 4.6.7`, imported as `z` from `astro/zod`): every field is `preprocess`ed (empty string / `null` → `undefined`, numbers/booleans/Dates coerced to strings, numeric strings to valid numbers, real calendar dates only, checked in UTC) and wrapped in `.optional().catch(undefined)` with a **logged warning** naming file + field. Missing `title` → folder/file name is used with a warning.
Finding: Zod 4's `.catch()` callback receives `undefined` when Astro calls `toJSONSchema()` during content-types generation; the fallback therefore warns only when the input is not `undefined`, so a normal build logs warnings **only** for genuinely invalid values (verified in the tolerance fixture: expected warnings only; clean seed build is warning-free).

### 3.4 Stop-gate items that require real accounts — **NOT RUN**

1. **Pages CMS tree editing in the real UI as an invited collaborator** — not run (no GitHub repository, no Pages CMS project, no invitation). The local proxies are the config tests, the `.pages.yml` validated against current docs, and fixture builds emulating the file layout the CMS is documented to write (`<name>/index.md`, nested children, `filename: '{primary}/index.md'`, `view: tree`).
2. **Editor failure visibility (break a build on purpose → owner gets the alert, old site stays up)** — not run (the workflow was never executed). Locally, the *build-failure half* was verified (collision/reserved fixtures fail the build with exit 1 and bilingual messages; the deploy job is gated on build success so the previous Pages artifact would remain live), but no Issue was ever opened by Actions.

---

## 4. Acceptance tests (§11) — what ran and what did not

### Ran locally and passed

| Command | Result |
| --- | --- |
| `npm ci` (repo root, from `package-lock.json`) | exit 0 — 341 packages |
| `npm run build` with base `/` (default env) | exit 0, no warnings; `crawl-dist passed (base "/", site "https://example.github.io"): 17 HTML files, 654 internal URLs, 49 canonical/og URLs, 17 sitemap URLs checked.` |
| `npm run build` with `BASE_PATH=/test-repo/`, `SITE_URL=https://example.github.io` | exit 0, no warnings; `crawl-dist passed (base "/test-repo/", site "https://example.github.io"): 17 HTML files, 654 internal URLs, 49 canonical/og URLs, 17 sitemap URLs checked.` |
| `npm run test:acceptance` | **23/23 passed, 0 failed** (exit 0) |
| `npm run test:pages-config` | **11/11 passed, 0 failed** (exit 0) |
| `npm run test:e2e` (Playwright + installed Chrome 159, headless) | **15/15 passed, 0 failed** (exit 0) |

Checklist mapping:

- **Clean build, base `/` and `/test-repo/`** — done (`test:acceptance` + manual runs above). The crawl runs automatically as `postbuild`, so a broken build cannot be silently deployed; it checks every internal `href`/`src`, missing base prefixes on root-relative URLs (HTML, CSS, sitemap, canonical, og), CSS `url(...)` references (fonts), canonical/og URLs, sitemap entries, and 404 links.
- **Crawl of `dist/` in both modes** — passed (counts above; identical 654 internal URLs in both modes, all carrying the base in `/test-repo/` mode).
- **Fixtures render or fail gracefully** — tolerance fixture (16 HTML pages, build succeeds with the expected warnings only): empty/invalid `date`/`order`, missing `title` (falls back to name), no frontmatter at all, `צה״ל` with gershayim + `ועדת "תרבות" וג'ון` (quotes removed from route, kept in title), spaces in names (`מדריך למתחילים` → `/מדריך-למתחילים/`), depth-4 nesting with 5 breadcrumb items, empty folder ignored, folder without `index.md` gets the generated folder page, unknown frontmatter keys accepted. Missing `settings/home/contact` fixture builds and renders Hebrew fallbacks ("ברוכים הבאים", "אתר המידע שלנו", "עדיין לא הוזנו פרטי קשר") with no `mailto:`/`tel:`/`og:image`.
- **Duplicate-route and reserved-name fixtures fail the build** — collision fixture (`צוות.md` vs `צוות/index.md`; `Hello World.md` vs `hello-world.md`): exit 1, Hebrew + English message naming both files; reserved fixture (`contact`, `404`, `uploads`, `_private`, root `index.md`): exit 1, every offending file named; `dist/index.html` is absent after the failed build (prebuild clean). Also `check:content` prints the same messages.
- **Draft appears nowhere** — draft fixture: 6 HTML files only, 5 draft tokens (title, token, route, slug variant, label) absent from every file in `dist/` (HTML, sitemap, etc.); seed draft `/טיוטה-לדוגמה/` (with `DRAFT-SEED-TOKEN-7Q2X`) absent from pages, tree, cards, recent list, sitemap and every file in `dist/`. Draft fails closed: only `false`/`null`/`undefined`/`''` publish — `"false"`, `0`, `"no"`, `"0"` all stay hidden (tested).
- **Security fixtures inert** — fixture containing `<script>alert(1)</script>`, `<img src=x onerror=...>`, `<a href="javascript:...">`, `<iframe>`, `<svg onload>`, `<form>`, `style`, raw `<img src="/uploads/x">`, Markdown `javascript:` link, raw `<script>` in the body: none of these execute or survive in the rendered `.prose` body; the only `<script>` in the output is the site's own drawer script; raw `<img src="/uploads/x">` is rewritten to `BASE + /uploads/x` with `loading`/`decoding` added. **SVG/oversized upload rejection** is asserted at config level (`.pages.yml` `extensions: [jpg, jpeg, png, webp]`, `maxsize: 5MB` on the media library and on every rich-text field) — not exercised in the hosted CMS UI.
- **`.pages.yml` validates; paths exist; `merge: true`** — 11 tests: valid YAML, expected top-level keys (no `site.path`), `merge: true`, `commit.identity: user`, media settings, every collection/file `name`/`label`/`path` exists, folder-with-`index.md` tree model and no slug field, `delete: false` on home/contact/settings, exact field names/types/required flags, Hebrew labels and help texts verbatim, image/rich-text limits repeated on every image field, every seed frontmatter key editable, all direct dependencies exact. `merge: true` proof is local: (a) config assertion, (b) tolerance fixture with unknown keys builds fine and keeps them in the source, (c) an emulated save round-trip (parse → merge form values → stringify → compare) preserves unconfigured keys. Not proven through the hosted CMS.
- **360px drawer** — `test:e2e` in real Chrome: hamburger at the right (≥44 px), drawer opens (`data-open="true"`, `aria-expanded="true"`, label `פתח תפריט` → `סגור תפריט`), pinned to the right edge, background (`#main-content`, `#site-footer`, brand, desktop nav) `inert`, `overflow: hidden`, focus moves to the close button, Tab/Shift+Tab wrap inside the drawer, Escape closes and returns focus to the hamburger (drawer hidden after the transition), backdrop click and close button close and restore focus, focus trap on the last link, body scroll lock; no failed requests or page errors.
- **Tree expands to active page** — on `/אודות/צוות/` only the `אודות` branch is open; on `/תוכניות/חוגים/צילום/` both `תוכניות` and `חוגים` are open; active link has `aria-current="page"`, weight 700, visible in the drawer; drawer navigation to `/שאלות-נפוצות/` works.
- **Mixed Hebrew/English/numbers, lists, quotes, tables; phone/email LTR, `tel:`/`mailto:`** — home table, blockquote, list, external link (`rel="noopener noreferrer"`), inline code with LTR direction; contact cards show `mailto:info@example.invalid` and `tel:+972500000000` wrapped in `<bdi dir="ltr">`; no horizontal overflow at 360 px on home, contact and the deep page.
- **Desktop navigation and breadcrumbs RTL** — at 1280 px the top-level nav links are visible (hamburger hidden) with active/current states; breadcrumbs render home on the right, `aria-hidden` chevrons (no raw `>` characters), current page as `<span aria-current="page">`, clicking navigates.
- **Accessibility / no-JS / 404** — every page: `lang="he"`, `dir="rtl"`, exactly one `<h1>`, no heading-level skips, skip link `#main-content` is the first Tab stop and works with Enter, `og:locale=he_IL`; without JavaScript content is readable, the drawer stays closed, and the drawer script is not readable as JS context (security); 404 page (unknown deep URL) returns HTTP 404 with the styled Hebrew page, `noindex, follow`, no canonical, no `og:url`, no sitemap link, working home/contact links.
- **Base `/test-repo/` in a real browser** — CSS loaded from `/test-repo/_astro/`, Heebo font applied (`document.fonts.load('700 32px Heebo', 'שלום')` resolves loaded), all images loaded with `/test-repo/uploads/` sources, favicon and sitemap prefixed, drawer link navigates to `/test-repo/אודות/` and CSS is still applied, breadcrumb home is `/test-repo/`, desktop nav hrefs all prefixed, skip link works, tel link works, unknown deep URL returns the styled 404 (served locally — GitHub Pages itself would do the same because `404.html` exists, but this is not verified on Pages).
- **CMS field config assertions** are in `tests/pages-config.test.mjs` (labels, help texts, limits); the note in README §1.1 that button captions in the hosted CMS may differ slightly is honest because the UI was not seen.
- **Final state** — `test:e2e` always rebuilds the seed site with base `/` at the end; `dist/` was left as the clean base `/` seed build (17 HTML files). Cleanup done: scratch logs and `tests/.tmp/` removed, spike `node_modules`/`dist`/`.astro` removed.

Total: **49 automated tests passing** (23 + 11 + 15).

### NOT RUN (real accounts / real infrastructure — report as not run, do not claim)

1. **Real editor test in Pages CMS as an invited collaborator** — creating a Hebrew page, adding a child page, uploading a phone photo to cover and body, clearing date/order, saving → live within minutes; editing the title → URL unchanged; toggling draft → page disappears; deleting a parent → children still reachable; home/contact not deletable. (Local proxies only: routing from file paths, draft hiding, generated folder page, `delete: false`, config tests.)
2. **Real deployment to GitHub Pages** — neither the build job nor the deploy job of `.github/workflows/deploy.yml` was executed (no repo, no remote, no push). `actions/configure-pages` outputs `SITE_URL`/`BASE_PATH` are assumed per docs; the workflow's YAML was reviewed but never run on `ubuntu-latest`.
3. **Publish-failure alert** — no Issue was ever opened, labelled, mentioned or updated; `actions/github-script` step untested at runtime.
4. **Deployed-site deep-URL 404 check** — only local static-server checks of `404.html` exist.
5. **CMS persistence of unconfigured frontmatter keys through an actual editor save (`merge: true`)** — config asserted and emulated locally, not tested in the hosted CMS.
6. **Upload rejection in the hosted CMS UI** (SVG, HEIC, >5 MB) — asserted in config only.
7. **Dependabot** behaviour — configuration file only.
8. **A real deploy of the `/test-repo/` base on GitHub Pages** — the base mode was verified locally in builds and in Chrome, not on Pages.

---

## 5. Defaults applied for the unanswered owner decisions (§2)

The §2 questions were not answered before the build (no owner in the loop). The recommended defaults were applied, recorded here and in README §3.10. **All are easy to change.**

| §2 question | What was built (default) | Change path |
| --- | --- | --- |
| 1. Repository name / address | Not assumed. Base path is fully configurable (`BASE_PATH` from `configure-pages` in CI, `/` locally). Both `/` and `/test-repo/` are tested. | If the repo is `<username>.github.io`, nothing to change; otherwise `configure-pages` supplies `/<repo>/`. |
| 2. Public repo acceptance | Cannot be accepted by an agent. Treated as **required owner acceptance**; flagged in README (top warning + §2.1) and in this report. Seed content contains only clearly marked placeholders and a reserved example domain (`example.invalid`). | Owner must accept in writing / publicly on GitHub before the repo is made public. |
| 3. URL language | Hebrew, derived from folder/file names (title-independent, no editor-typed slug). Gershayim/apostrophes/quotes/punctuation are stripped, spaces → hyphens, Latin lower-cased, dots removed. | Would need a code change (route function + tests). |
| 4. Site identity | Placeholders: site name `שם האתר שלכם (דוגמה)`, description `זהו תיאור לדוגמה לאתר מידע בעברית…`, placeholder footer text, `/uploads/og-default.jpg`, `public/favicon.svg`. | Edit in Pages CMS ("הגדרות אתר") / replace `favicon.svg` (developer). |
| 5. Contact exposure | **Placeholder only**: `info@example.invalid`, `050-000-0000`, `רחוב הדוגמה 1…`. No real personal details exist anywhere in the repo. | First ask the owner about exposure; the editor enters real details in Pages CMS ("יצירת קשר"). |
| 6. Who edits / alerts / succession | No invitations sent. README documents invitation/removal, shared-account rules + password rotation, optional `vars.SITE_OWNER` for alerts, and succession/transfer. | Owner decides; see §7 "Owner actions". |
| 7. Content scale | No figures assumed. Depth 4 supported (README advises ≤3), home shows at most 6 recent dated pages, everything static; fine for thousands of pages. | — |
| 8. Indexing & extras | Search engines **may index** (no `noindex` on normal pages; 404 is `noindex, follow`; drafts absent). No analytics, search, comments, contact form. No built-in accessibility-statement page; an **optional** `accessibilityUrl` field in site settings renders a footer link only when filled. | Remove the sitemap/allow indexing per-page would be a code change; set `accessibilityUrl` in CMS. |
| 9. New pages | Editor chooses via the draft toggle; a new page is **published by default** (`draft` absent/false). Draft fails closed. README advises saving as draft first if unsure. | Set the CMS default or advise editors. |
| 10. Renames | **Allowed** for editors, with warnings in the editor guide: renaming a page changes its URL; old links break; no automatic redirects; title changes are safe. Deleting a parent leaves children reachable through the generated folder page. | Redirect support needs a developer; disabling rename in `.pages.yml` is possible but pages are folder-based so it was kept enabled. |

Additional decisions taken because the spec left them open:
- **Folder without `index.md`** (e.g. parent deleted, seed `/מידע/`): the site generates a page for that folder in navigation, with an automatic Hebrew notice ("עדיין לא נכתב תוכן לעמוד התיקייה הזה, אבל הדפים שבתוכו זמינים כאן למטה — אפשר להגיע אליהם גם דרך התפריט.") and a list of its children. Empty folders are ignored.
- **Ordering**: `order` ascending first, then `label.localeCompare(…, 'he')`.
- **Home "recent" section**: up to 6 published pages with a date, newest first; date formatted `he-IL` long in UTC (e.g. `28 בדצמבר 2026`).
- **`ogImage`** must be an internal `/uploads/...` path; the crawl rejects an external og:image (documented in README §2.2). Empty is allowed (no og:image).
- **No `site.path`** in `.pages.yml`: nested Hebrew tree paths do not fit the one-segment token rules reliably, so the "Open page" links are omitted rather than misleading (spec §6 allows omitting).
- **H1 in body** is demoted to H2 so every page has exactly one `<h1>`.
- **Seed extras**: `scripts/generate-seed-images.mjs` regenerates the placeholder images; `src/content/site/*.md` fixed files are edited through dedicated CMS file entries.

---

## 6. Deviations from the spec, and why

1. **CI workflow uses explicit build/deploy steps instead of `withastro/action`.** The official action runs `npm install`, which can drift from `package-lock.json`; the spec requires `npm ci` and a committed lockfile. The explicit workflow pins every action by SHA, runs `npm ci` then `npm run build`, and passes `SITE_URL`/`BASE_PATH` from `configure-pages`. The `notify-failure` job also uses `actions/github-script` pinned by SHA.
2. **First rehype plugin is `rehype-raw` (before sanitising).** Required because Astro applies its own `rehype-raw` *after* user plugins; see §3.2. This is a strengthening of the spec's pipeline, with no change to its behaviour for Markdown content.
3. **`rehypeDropDangerous` runs before `rehype-sanitize`.** `rehype-sanitize` alone unwraps some elements and leaves their text/children; the extra plugin removes `<script>/<style>/<iframe>/<form>/<svg>/<noscript>` etc. **with their content**, which is the safer reading of "strips … injection".
4. **Body `<h1>` → `<h2>` demotion** (`rehypeDemoteH1`), to keep one `<h1>` per page regardless of editor input.
5. **Prebuild `dist/` cleanup (`scripts/clean-dist.mjs`).** On Windows, Astro 7's `emptyDir` silently left stale Hebrew-named directories/files in `dist/` (observed with fixture builds), which would publish residue. The script removes `dist/` recursively with retries and fails loudly; wired as `prebuild` (and `npm run clean`). Verified: stale markers and previous-base fixture directories are gone after every build.
6. **Route guard exits via `process.exit(1)` after writing to stderr** instead of throwing from `astro:config:setup`. Throwing there made Astro's teardown crash with a libuv assertion (`exit=-1073740791`) on Windows; the direct exit gives a clean status 1, the same bilingual message block as `check-content.mjs`, and no `dist/index.html`.
7. **Breadcrumbs always include a home crumb.** The first implementation omitted `בית` on inner pages; tests now assert home is present on the right; fixed in `src/pages/[...path].astro`.
8. **Drawer CSS visibility transition.** With `visibility` transitioning over 0.25 s, the drawer stayed `hidden` at the moment `closeBtn.focus()` ran, so focus stayed on the hamburger. Fixed: visibility flips immediately on open and is delayed on close (`src/styles/global.css`); reduced-motion override unchanged.
9. **Markdown destinations containing Hebrew are percent-encoded** by the Markdown renderer. Accepted and documented; raw HTML `href`s stay unencoded. Both work in browsers; the crawl decodes before resolving.
10. **Home/contact/settings frontmatter content** lives in `src/content/site/*.md` (shown as fixed file entries in Pages CMS). `ogImage` restricted to internal uploads (see §5).
11. **`astro.config.mjs` `markdown.processor: unified()`** from `@astrojs/markdown-remark` rather than the Astro 7 Sätteri default — mandated by the spec and confirmed in the spike; `devToolbar: { enabled: false }`.
12. **`@astrojs/sitemap`** generates `sitemap-index.xml` + `sitemap-0.xml`; the crawl validates its URLs, and the layout emits the sitemap link only on indexable pages.
13. **Spike scripts and outputs are committed** under `spikes/phase0/` as evidence; their throwaway `site/node_modules`, `dist`, `.astro` were deleted (and are gitignored anyway).
14. **Nothing from the spec was dropped.** Out-of-scope v1 items (search/Pagefind, comments, analytics, contact form/backend, per-person roles, approval workflow, custom domain, extra languages) were intentionally **not** built, as required.

---

## 7. Exact owner actions still needed

Nothing below can be done by the building agent (it needs the owner's GitHub account, Pages CMS account and decisions).

**Decisions / acceptance (before anything goes public)**
1. **Accept the public-repository model in writing**: free GitHub Pages needs a public repo, the site is public, and drafts, deleted text, deleted photos, photo metadata and contact details stay in public git history forever. Never describe the site as private or fully secure.
2. **Choose the repository name/address** (`<username>.github.io` vs a project repo). No code change is needed either way; the workflow reads the base path from GitHub Pages.
3. **Answer §2 items 4–8**: real site name, logo/favicon, footer text, SEO description, social-share image (`ogImage`), real contact details (and accept scraping risk or use a less exposed pattern), editors' names/emails and invite model, `SITE_OWNER`, content scale, indexing wish, whether an accessibility statement (הצהרת נגישות) is required. Defaults currently in place are listed in §5.

**One-time setup in GitHub / Pages CMS**
4. **Create the GitHub repository** (public; no need to initialise with files) and push this local repo (`git remote add origin … && git push -u origin main`). Nothing was pushed; there is no remote.
5. **Enable 2FA on the owner's GitHub account** (mandatory — the owner is the only repository administrator).
6. **Enable GitHub Pages**: Settings → Pages → Build and deployment → Source: **GitHub Actions**.
7. **(Recommended) Create the repository variable `SITE_OWNER`**: Settings → Secrets and variables → Actions → Variables → `SITE_OWNER` = GitHub username (so publish-failure issues mention the right person; otherwise the repository owner is mentioned).
8. **Connect Pages CMS**: sign in at `app.pagescms.org` with GitHub, install/connect the repository; `.pages.yml` is read from the repo. Then open the editor once and compare labels/help texts with README §1 — if the hosted UI differs, report back to the developer for README/config adjustment.
9. **Invite editors** in Pages CMS → Collaborators (individual email invites recommended; shared-user rules and password rotation are in README §2.3). Remove an editor immediately when their role ends; if a shared account exists, rotate its password.
10. **Replace all placeholder content** before sharing the site: site name/description/footer (`הגדרות אתר`), `ogImage`, `accessibilityUrl`, home page, contact details, all sample pages and the sample draft, and delete the sample images in `public/uploads/` that are no longer used (README §2.2). Placeholder contact details are `info@example.invalid`, `050-000-0000`, `רחוב הדוגמה 1` — never keep them live.
11. **Check that the first deploy is green**: GitHub → repo → Actions → "Deploy to GitHub Pages" on `main`; the site URL is shown in Settings → Pages. Note that the repository currently contains the Hebrew draft `טיוטה-לדוגמה`; the token `DRAFT-SEED-TOKEN-7Q2X` is sample content and can be removed with the rest of the seed pages.

**Named responsibility (decide and write down)**
12. **Dependency-update duty**: name the one person responsible for triaging Dependabot PRs weekly (README §2.7). Dependabot configuration exists; it is not enabled or verified until the repo is on GitHub.
13. **Succession**: name at least one trusted second person who knows where the repo, GitHub account and README are, and document the ownership-transfer steps (README §2.8).

**Real-account verifications still owed (the spec's "NOT RUN" list)**
14. **Invited-collaborator editor test in the real Pages CMS** (not as owner): create a Hebrew page, add a child page, upload a phone photo to cover and body, clear date/order, save → live within minutes; edit the title → URL unchanged; toggle draft → page disappears; delete a parent → children still reachable; home/contact cannot be deleted.
15. **Publish-failure alert test**: deliberately commit a small route collision (or equivalent), confirm the old site stays up, confirm an Issue labelled `publish-failure` is opened/updated and mentions the owner, then revert the commit in the GitHub web UI and confirm redeploy (recovery runbook README §2.5).
16. **Deployed deep-URL 404 check**: open `https://<site>/<base>/<nonexistent>/deep/path` and confirm the styled Hebrew 404 page with HTTP status 404.
17. **Real deploy check of `/test-repo/` base** if a project repository was chosen: confirm CSS, fonts, images and navigation load on the live site (locally verified in Chrome only).
18. **CMS save of a page containing an unknown frontmatter key** (`merge: true`): verify the key survives an editor save in the hosted CMS (emulated locally only), and that an SVG/>5 MB upload is rejected by the UI.
19. **Photo-privacy check in the real flow**: confirm with editors that location metadata is stripped before upload; if the owner accepts the risk instead, record that decision in writing.

---

## 8. Known limitations and notes

- **Not tested in this build**: all live GitHub/Pages CMS interactions (see §4). Claims about GitHub Pages behaviour (e.g. `404.html` being served for deep unknown URLs on project sites) come from the platform's documented behaviour, **not** from a live test.
- **The shared editor account is allowed but cannot be individually attributed**: commits use the shared identity (`commit.identity: user`), which the spec accepts; README states the trade-off.
- **No custom domain, no search, no analytics, no contact form, no approval workflow, no per-person roles** — out of scope v1 by the spec.
- **Generated seed images** are placeholders made by `scripts/generate-seed-images.mjs`; replace them with real photos (respecting the image rules in README §1.8) before publishing.
- **`npm ci` and all tests were run on Windows only** (Node 24.12.0, npm 11.6.2, Chrome 159). The CI workflow targets `ubuntu-latest` with Node 24 and was not executed; no platform-specific code was intentionally added (the `clean-dist` script handles a Windows quirk but is portable).
- **The Pages CMS UI itself was never seen**; `.pages.yml` keys were verified against the current documentation only. If Pages CMS changed a key or a caption, the editor guide wording or config may need a small adjustment.
- **Local git**: branch `main`, 1 code commit (`00047c1`, 110 files) plus this report; no remote, no push, no GitHub repository created, no deployment, no invitations, no real personal data anywhere.
