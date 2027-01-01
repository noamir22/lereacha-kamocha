// §11 acceptance tests that can run locally: builds (base "/" and "/test-repo/"), dist crawl,
// tolerance / draft / security / failure fixtures. Run with `npm run test:acceptance`.
// Real Pages CMS editor tests and the real GitHub Pages deploy are NOT covered here (see BUILD_REPORT.md).
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { routeSegmentsFromPath } from '../src/lib/routes.mjs';
import {
  ROOT, DIST, createSuite, assert, assertEqual, assertIncludes, assertNotIncludes, assertMatch, assertNotMatch,
  runBuild, listHtml, listTextFiles, distHas, readDistHtml, readDist, stripTags, decodeEntities, h1Texts,
  headingProblems, mainHtml, drawerHtml, drawerLabels, sitemapLocs, sitemapPaths,
} from './harness.mjs';

const t = createSuite('Acceptance tests');
const fixtureSite = 'tests/fixtures/site';
// // The rich placeholder seed pages (tree depth 3, folder-only category, sample draft, etc.) now live
// // in this fixture so the general site-feature tests keep covering every rendering path, while the
// // real src/content/pages holds the published "לרעך כמוך" clinic pages tested separately below.
const SEED_PAGES = 'tests/fixtures/seed-site/pages';
const SEED_SITE = 'tests/fixtures/seed-site/site';
const crawlLine = (base) => new RegExp(`crawl-dist passed \\(base "${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`);
const SITE = 'https://example.github.io';

function assertCleanBuild(result, label) {
  assertEqual(result.status, 0, `${label}: build exited ${result.status}\n${result.output.slice(-4000)}`);
  assertMatch(result.output, /crawl-dist passed/, `${label}: postbuild crawl did not report success`);
  const real = result.output
    .split(/\r?\n/)
    .filter((l) => /\[WARN\]|\[ERROR\]|npm warn|npm error|DeprecationWarning/i.test(l));
  assertEqual(real, [], `${label}: build printed warnings/errors`);
}

function checkHeadings(html) {
  return headingProblems(html);
}

/* ------------------------------------------------------------------ */
/* 1. Seed site, base "/"                                              */
/* ------------------------------------------------------------------ */
let seedHomeHtml = '';

await t.test('build seed site with base "/": clean, new pages present, no warnings', async () => {
  const r = runBuild({ PAGES_DIR: SEED_PAGES, SITE_DIR: SEED_SITE, BASE_PATH: undefined, SITE_URL: undefined });
  assertCleanBuild(r, 'seed base /');
  assertMatch(r.output, /route-guard: 14 content files checked/, 'route guard should count 14 content files');
  assertMatch(r.output, /17 page\(s\) built/, 'expected 17 pages');
  assertMatch(r.output, crawlLine('/'), 'crawl should report base "/"');
  const html = listHtml();
  assertEqual(html.length, 17, `expected 17 HTML files, got ${html.join(', ')}`);
  for (const rel of [
    '404.html', 'contact/index.html', 'index.html',
    'אודות/index.html', 'אודות/היסטוריה/index.html', 'אודות/צוות/index.html',
    'חדשות/index.html', 'חדשות/פתיחת-שנת-הלימודים/index.html', 'חדשות/קייטנת-הקיץ/index.html',
    'מידע/index.html', 'מידע/הגעה/index.html', 'מידע/שעות-פתיחה/index.html',
    'שאלות-נפוצות/index.html',
    'תוכניות/index.html', 'תוכניות/חוגים/index.html', 'תוכניות/חוגים/צילום/index.html', 'תוכניות/סיורים/index.html',
  ]) {
    assert(distHas(rel), `missing built page: ${rel}`);
  }
});

await t.test('seed site: draft page leaves no trace (no route, tree entry, card, sitemap or text)', async () => {
  assert(!distHas('טיוטה-לדוגמה'), 'draft folder must not exist in dist');
  assert(!listFilesUnderDist().some((f) => f.includes('טיוטה-לדוגמה')), 'no dist file may reference the draft folder');
  const texts = listTextFiles();
  for (const { rel, content } of texts) {
    assertNotIncludes(content, 'DRAFT-SEED-TOKEN-7Q2X', `draft token leaked in ${rel}`);
    assertNotIncludes(content, 'עמוד בטיוטה', `draft title leaked in ${rel}`);
    assertNotIncludes(content, 'טיוטה-לדוגמה', `draft route leaked in ${rel}`);
  }
  const locs = sitemapLocs();
  assertEqual(locs.length, 16, 'sitemap should list 16 indexable pages (17 pages minus 404)');
  assert(!locs.some((l) => decodeURIComponent(l).includes('טיוטה')), 'sitemap must not contain the draft page');
  assert(!locs.some((l) => /\/404\//.test(l) || l.endsWith('/404.html')), 'sitemap must not contain the 404 page');
  const paths = sitemapPaths(SITE, '/');
  assert(paths.includes('/אודות/צוות/'), 'sitemap should contain the Hebrew team page');
  assert(paths.includes('/שאלות-נפוצות/'), 'sitemap should contain the single-file FAQ page');
});

await t.test('seed site: every page is RTL Hebrew with one h1, no heading skips, skip link first', async () => {
  for (const rel of listHtml()) {
    const html = readDistHtml(rel);
    assertMatch(html, /<html lang="he" dir="rtl">/, `${rel}: html lang/dir`);
    const problems = checkHeadings(html);
    assertEqual(problems, [], `${rel}: heading problems`);
    assertEqual(h1Texts(html).length, 1, `${rel}: expected exactly one h1`);
    assertMatch(html, /<body[^>]*>\s*<a href="#main-content" class="skip-link">דלג לתוכן הראשי<\/a>/, `${rel}: skip link must be the first thing in <body>`);
    assertMatch(html, /<main id="main-content"[^>]*>/, `${rel}: #main-content target`);
    assertMatch(html, /<meta name="viewport"/, `${rel}: viewport meta`);
    assertIncludes(html, '<meta property="og:locale" content="he_IL">', `${rel}: og:locale`);
  }
});

await t.test('seed site: 404 page is Hebrew, noindex, has no canonical and base-correct links', async () => {
  const html = readDistHtml('404.html');
  assertIncludes(html, '<meta name="robots" content="noindex, follow">', '404 robots meta');
  assertNotIncludes(html, 'rel="canonical"', '404 must not have a canonical link');
  assertNotIncludes(html, 'og:url', '404 must not have og:url');
  assertNotIncludes(html, 'rel="sitemap"', '404 must not link the sitemap');
  assertEqual(h1Texts(html)[0], 'הדף שחיפשתם לא נמצא', '404 h1');
  assertMatch(html, /<a href="\/" class="btn-primary">חזרה לעמוד הבית<\/a>/, '404 home link');
  assertMatch(html, /<a href="\/contact\/" class="btn-secondary">יצירת קשר<\/a>/, '404 contact link');
});

await t.test('seed site: canonical URLs use site + base and percent-encoded Hebrew', async () => {
  const cases = [
    ['index.html', '/'],
    ['contact/index.html', '/contact/'],
    ['אודות/צוות/index.html', '/אודות/צוות/'],
    ['תוכניות/חוגים/צילום/index.html', '/תוכניות/חוגים/צילום/'],
  ];
  for (const [rel, route] of cases) {
    const html = readDistHtml(rel);
    const expected = SITE + encodeURI(route);
    const m = /<link rel="canonical" href="([^"]+)">/.exec(html);
    assert(m, `${rel}: canonical link missing`);
    assertEqual(m[1], expected, `${rel}: canonical URL`);
    const og = /<meta property="og:url" content="([^"]+)">/.exec(html);
    assert(og, `${rel}: og:url missing`);
    assertEqual(og[1], expected, `${rel}: og:url`);
    const ogImg = /<meta property="og:image" content="([^"]+)">/.exec(html);
    assert(ogImg, `${rel}: og:image missing (settings.ogImage should be the fallback)`);
    assert(ogImg[1].startsWith(SITE + '/'), `${rel}: og:image must be absolute: ${ogImg[1]}`);
  }
});

await t.test('seed site: home page shows recent dated pages newest first, excluding the draft', async () => {
  const html = readDistHtml('index.html');
  const idx = html.indexOf('id="recent-heading"');
  assert(idx > 0, 'home page must have the recent section');
  const section = html.slice(idx, html.indexOf('</section>', idx));
  const titles = [...section.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => stripTags(m[1]));
  assertEqual(titles, [
    'חדשות ועדכונים (דוגמה)',
    'פתיחת שנת הלימודים (דוגמה)',
    'שאלות נפוצות (דוגמה)',
    'חוג צילום (דוגמה)',
    'תוכניות ופעילויות (דוגמה)',
    'חוגים (דוגמה)',
  ], 'recent pages order');
  assertIncludes(section, '<time datetime="2026-12-28">28 בדצמבר 2026</time>', 'Hebrew long date in recent cards');
  assertNotIncludes(section, 'עמוד בטיוטה', 'draft must not appear in recent cards');
  // first dated page has the newest date; dates must be descending
  const dates = [...section.matchAll(/<time datetime="(\d{4}-\d{2}-\d{2})">/g)].map((m) => m[1]);
  assertEqual(dates, [...dates].sort().reverse(), 'recent cards must be newest first');
});

await t.test('seed site: home body Markdown is prefixed, external links get rel, images lazy', async () => {
  const html = readDistHtml('index.html');
  assertMatch(html, /<a href="\/contact\/"[^>]*>עברו לעמוד יצירת הקשר<\/a>/, 'markdown internal link');
  // The dead link to the removed seed team page was removed from the placeholder home page
  // (the real team page is a draft and must not be linked from a published page).
  // Checked on the home source: in this fixture build the drawer legitimately links the
  // seed-site fixture's team page, so the rendered HTML is the wrong place to assert it.
  assertNotIncludes(fs.readFileSync(path.join(ROOT, 'tests/fixtures/seed-site/site/home.md'), 'utf8'), '/אודות/צוות/', 'seed fixture home must not link the removed seed team page');
  assertMatch(html, /<a href="https:\/\/he\.wikipedia\.org\/" rel="noopener noreferrer">ויקיפדיה העברית<\/a>/, 'external markdown link rel');
  assertMatch(html, /<img src="\/uploads\/hero-sample\.webp" alt="איור דוגמה: כרטיס מידע עם צבעים בגווני ירוק וכתום"/, 'hero image with alt');
  assertMatch(html, /<img src="\/uploads\/body-sample\.webp" alt="איור לדוגמה בתוך גוף העמוד" loading="lazy" decoding="async"/, 'markdown image gets lazy/async');
  assertIncludes(html, '<table>', 'markdown table');
  assertIncludes(html, '<blockquote>', 'markdown blockquote');
  assertIncludes(html, '<h3 id=', 'markdown h3 heading with id');
  seedHomeHtml = html;
});

await t.test('seed site: contact page has LTR-isolated mailto and tel:+972 links', async () => {
  const html = readDistHtml('contact/index.html');
  assertMatch(html, /<a href="mailto:info@example\.invalid"[^>]*>[\s\S]*?<bdi dir="ltr"[^>]*>info@example\.invalid<\/bdi>/, 'mailto card');
  assertMatch(html, /<a href="tel:\+972500000000"[^>]*>[\s\S]*?<bdi dir="ltr"[^>]*>050-000-0000<\/bdi>/, 'tel card (dashes stripped, +972 kept, shown LTR)');
  assertIncludes(html, 'אימייל', 'email label');
  assertIncludes(html, 'טלפון', 'phone label');
  assertIncludes(html, 'כתובת', 'address label');
  assertIncludes(html, 'רחוב הדוגמה 1', 'address value');
  assertNotIncludes(html, 'דרכי יצירת קשר עם undefined', 'meta description must not contain undefined');
});

await t.test('seed site: folder-only category (מידע) gets a generated page listing its children', async () => {
  const html = readDistHtml('מידע/index.html');
  assertEqual(h1Texts(html)[0], 'מידע', 'folder-only h1 uses folder name');
  assertIncludes(html, 'עדיין לא נכתב תוכן לעמוד התיקייה הזה', 'folder-only note');
  const main = mainHtml(html);
  assertIncludes(main, 'href="/מידע/שעות-פתיחה/"', 'link to child 1');
  assertIncludes(main, 'href="/מידע/הגעה/"', 'link to child 2');
  // order: שעות פתיחה (order 1) then הגעה (order 2)
  assert(main.indexOf('שעות פתיחה (דוגמה)') < main.indexOf('איך מגיעים אלינו (דוגמה)'), 'children cards follow order');
});

await t.test('seed site: category pages list children as cards; breadcrumbs and drawer are correct RTL', async () => {
  const html = readDistHtml('אודות/צוות/index.html');
  // breadcrumbs: בית > אודות (link) > הצוות שלנו (current, no link)
  const crumb = /<nav aria-label="פירורי לחם">([\s\S]*?)<\/nav>/.exec(html);
  assert(crumb, 'breadcrumbs nav missing');
  assertIncludes(crumb[1], 'href="/"', 'breadcrumb home link');
  assertIncludes(crumb[1], 'href="/אודות/"', 'breadcrumb parent link');
  assertIncludes(crumb[1], '<span aria-current="page"', 'current crumb is plain text');
  const crumbText = stripTags(crumb[1]);
  assertIncludes(crumbText, 'בית', 'breadcrumb text home');
  assertIncludes(crumbText, 'אודות', 'breadcrumb text parent');
  assertIncludes(crumbText, 'הצוות שלנו (דוגמה)', 'breadcrumb text current');
  assert(!/[<>]/.test(crumbText), `breadcrumb must not use raw > separators: ${crumbText}`);
  assertIncludes(crumb[1], 'aria-hidden="true"', 'breadcrumb chevrons are decorative');
  // children cards on a category page
  assertIncludes(html, 'ההיסטוריה של', 'child card present on אודות page');
  // drawer: active page auto-expands ancestors and is marked aria-current
  const drawer = drawerHtml(html);
  const openCount = (drawer.match(/<details[^>]*\bopen\b/g) || []).length;
  assertEqual(openCount, 1, 'exactly the ancestor אודות should be expanded');
  assertMatch(drawer, /<a href="\/אודות\/צוות\/"[^>]*aria-current="page"/, 'active drawer link has aria-current=page');
  const deep = readDistHtml('תוכניות/חוגים/צילום/index.html');
  const deepDrawer = drawerHtml(deep);
  assertEqual((deepDrawer.match(/<details[^>]*\bopen\b/g) || []).length, 2, 'both ancestors (תוכניות, חוגים) should be expanded on the deep page');
  assertMatch(deepDrawer, /<a href="\/תוכניות\/חוגים\/צילום\/"[^>]*aria-current="page"/, 'deep active link');
  const deepCrumb = /<nav aria-label="פירורי לחם">([\s\S]*?)<\/nav>/.exec(deep);
  assertEqual((deepCrumb[1].match(/<li\b/g) || []).length, 4, 'deep page has 4 breadcrumb items');
});

await t.test('seed site: drawer navigation order follows order then Hebrew label; draft absent', async () => {
  const labels = drawerLabels(seedHomeHtml);
  assertEqual(labels, [
    'בית',
    'אודות (דוגמה)',
    'הצוות שלנו (דוגמה)',
    'ההיסטוריה של "העמותה" (דוגמה)',
    'תוכניות ופעילויות (דוגמה)',
    'חוגים (דוגמה)',
    'חוג צילום (דוגמה)',
    'סיורים והדרכות (דוגמה)',
    'חדשות ועדכונים (דוגמה)',
    'פתיחת שנת הלימודים (דוגמה)',
    'קייטנת הקיץ (דוגמה)',
    'שאלות נפוצות (דוגמה)',
    'מידע',
    'שעות פתיחה (דוגמה)',
    'איך מגיעים אלינו (דוגמה)',
    'יצירת קשר',
  ], 'drawer link order');
  assert((seedHomeHtml.match(/<details[^>]*\bopen\b/g) || []).length === 0, 'no drawer section should be expanded on the home page');
});

await t.test('seed site: desktop nav exists in the header, hamburger has a11y attributes', async () => {
  assertMatch(seedHomeHtml, /<button\s+id="menu-toggle"[\s\S]*?aria-expanded="false"[\s\S]*?aria-controls="site-drawer"[\s\S]*?aria-label="פתח תפריט"/, 'hamburger attributes');
  assertMatch(seedHomeHtml, /<nav aria-label="ניווט ראשי" class="desktop-nav[^"]*"/, 'desktop nav present (shown from lg via CSS)');
  assertMatch(seedHomeHtml, /<aside id="site-drawer"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-label="תפריט ניווט"[^>]*inert/, 'drawer is a hidden modal dialog initially');
  assertMatch(seedHomeHtml, /id="drawer-backdrop"/, 'drawer backdrop exists');
  // Fonts are self-hosted (no Google Fonts / third-party scripts in v1).
  assertNotIncludes(seedHomeHtml, 'fonts.googleapis.com', 'no Google Fonts');
  assertNotIncludes(seedHomeHtml, 'fonts.gstatic.com', 'no Google Fonts');
  assertNotMatch(seedHomeHtml, /<script[^>]+\bsrc=/, 'no external scripts');
  assertEqual((seedHomeHtml.match(/<script\b/g) || []).length, 1, 'only one inline script (drawer)');
});

/* ------------------------------------------------------------------ */
/* 2. Seed site, base "/test-repo/"                                    */
/* ------------------------------------------------------------------ */
await t.test('build seed site with base "/test-repo/": clean, all internal URLs prefixed', async () => {
  const r = runBuild({ PAGES_DIR: SEED_PAGES, SITE_DIR: SEED_SITE, BASE_PATH: '/test-repo/', SITE_URL: SITE });
  assertCleanBuild(r, 'seed base /test-repo/');
  assertMatch(r.output, crawlLine('/test-repo/'), 'crawl should report base /test-repo/');
  assertMatch(r.output, /17 page\(s\) built/, 'expected 17 pages');
  const htmlFiles = listHtml();
  assertEqual(htmlFiles.length, 17, 'expected 17 HTML files');
  for (const rel of htmlFiles) {
    const html = readDistHtml(rel);
    // every root-relative href/src (not protocol-relative) must start with the base
    for (const m of html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)) {
      const value = m[1];
      if (value.startsWith('//')) continue;
      assert(value === '/test-repo/' || value.startsWith('/test-repo/'), `${rel}: root-relative URL missing base: ${value}`);
    }
    assertNotMatch(html, /\b(?:href|src)="\/(?!test-repo\/)/, `${rel}: root-relative URL without /test-repo/ prefix`);
    assertNotIncludes(html, '/uploads/../', `${rel}: odd path`);
  }
});

await t.test('seed site base /test-repo/: canonical, og, sitemap, CSS/fonts, favicon and Markdown links carry base', async () => {
  const home = readDistHtml('index.html');
  const contact = readDistHtml('contact/index.html');
  const team = readDistHtml('אודות/צוות/index.html');
  const cssHref = /<link rel="stylesheet" href="([^"]+)">/.exec(home)?.[1];
  assert(cssHref && cssHref.startsWith('/test-repo/_astro/'), `stylesheet must carry base: ${cssHref}`);
  const css = readDist(path.join('_astro', path.basename(cssHref)));
  assertMatch(css, /url\(\/test-repo\/_astro\/heebo-hebrew-400-normal\.[^)]+\.woff2\)/, 'font URLs in CSS must carry base');
  assertNotMatch(css, /url\(\/_astro\//, 'no CSS url may miss the base prefix');
  assertIncludes(home, 'href="/test-repo/favicon.svg"', 'favicon carries base');
  assertIncludes(home, 'href="/test-repo/sitemap-index.xml"', 'sitemap link carries base');
  assertMatch(home, /<a href="\/test-repo\/contact\/"[^>]*>עברו לעמוד יצירת הקשר<\/a>/, 'markdown internal link prefixed');
  // As above: assert on the placeholder home source, not the fixture-rendered HTML.
  assertNotIncludes(fs.readFileSync(path.join(ROOT, 'src/content/site/home.md'), 'utf8'), '/אודות/צוות/', 'removed seed team page must not be linked from placeholder home');
  assertMatch(home, /<img src="\/test-repo\/uploads\/hero-sample\.webp"/, 'hero image prefixed');
  assertMatch(home, /<img src="\/test-repo\/uploads\/body-sample\.webp"/, 'markdown image prefixed');
  assertIncludes(contact, 'href="tel:+972500000000"', 'tel link unaffected by base');
  assertIncludes(contact, 'href="mailto:info@example.invalid"', 'mailto link unaffected by base');
  assertEqual(/<link rel="canonical" href="([^"]+)">/.exec(team)?.[1], `${SITE}/test-repo/${encodeURI('אודות/צוות/').replace(/^\//, '')}`, 'canonical for team page');
  assertEqual(/<link rel="canonical" href="([^"]+)">/.exec(home)?.[1], `${SITE}/test-repo/`, 'canonical for home');
  // sitemap index + child
  assertEqual(sitemapLocs('sitemap-index.xml'), [`${SITE}/test-repo/sitemap-0.xml`], 'sitemap index loc');
  const locs = sitemapLocs();
  assertEqual(locs.length, 16, '16 sitemap URLs');
  for (const loc of locs) assert(loc.startsWith(`${SITE}/test-repo/`), `sitemap loc without site+base: ${loc}`);
  assert(sitemapPaths(SITE, '/test-repo/').includes('/אודות/צוות/'), 'sitemap paths decode with base stripped');
  // 404 links carry base
  const notFound = readDistHtml('404.html');
  assertMatch(notFound, /<a href="\/test-repo\/" class="btn-primary">/, '404 home link prefixed');
  assertMatch(notFound, /<a href="\/test-repo\/contact\/" class="btn-secondary">/, '404 contact link prefixed');
  // folder-only page links carry base
  assertIncludes(readDistHtml('מידע/index.html'), 'href="/test-repo/מידע/הגעה/"', 'folder-only child link prefixed');
});

/* ------------------------------------------------------------------ */
/* 3. Tolerance fixtures                                               */
/* ------------------------------------------------------------------ */
await t.test('tolerance fixtures: build succeeds with readable warnings; invalid fields fall back safely', async () => {
  const r = runBuild({ PAGES_DIR: 'tests/fixtures/tolerance/pages', SITE_DIR: fixtureSite, BASE_PATH: '/test-repo/', SITE_URL: SITE });
  assertEqual(r.status, 0, `tolerance build failed\n${r.output.slice(-4000)}`);
  assertMatch(r.output, crawlLine('/test-repo/'), 'tolerance crawl');
  assertMatch(r.output, /route-guard: 9 content files checked/, 'tolerance content files');
  assertMatch(r.output, /\[content-schema\] שדה "date": תאריך לא קיים/, 'warning for impossible date');
  assertMatch(r.output, /\[content-schema\] שדה "order":/, 'warning for non-numeric order');
  assertMatch(r.output, /\[content-schema\] שדה "cover":/, 'warning for object cover');
  assertMatch(r.output, /\[content-schema\] שדה "coverAlt":/, 'warning for list coverAlt');
  assertMatch(r.output, /לעמוד "בלי-כותרת" חסרה כותרת/, 'warning for missing title (folder page)');
  assertMatch(r.output, /לעמוד "בלי-frontmatter" חסרה כותרת/, 'warning for missing title (no frontmatter)');
  // summary: 12345 is coerced quietly, so there must be no warning for summary/title
  assertNotMatch(r.output, /\[content-schema\] שדה "summary"/, 'numeric summary should be coerced without warning');
  assertNotMatch(r.output, /\[content-schema\] שדה "title"/, 'title should not warn');
  assertEqual(listHtml().length, 16, 'tolerance fixture should build 16 HTML files');
  assert(!distHas('תיקייה-ריקה'), 'empty folder must be ignored');
  assert(!sitemapLocs().some((l) => decodeURIComponent(l).includes('תיקייה-ריקה')), 'empty folder must not be in sitemap');
});

await t.test('tolerance fixtures: empty/invalid values, missing frontmatter/title, geresh/gershayim, spaces, depth 4', async () => {
  // empty optional fields: nothing rendered, no warnings (checked above)
  const empty = readDistHtml('שדות-ריקים/index.html');
  assertEqual(h1Texts(empty)[0], 'עמוד עם שדות ריקים', 'empty-fields h1');
  assertNotIncludes(empty, '<time', 'empty date must not render a time element');
  assertNotIncludes(empty, '<figure', 'empty cover must not render a cover figure');
  assertIncludes(empty, '<meta name="description" content="אתר מידע לבדיקות הקבלה של התבנית.">', 'empty summary falls back to site description');

  // invalid optional fields: dropped, never "Invalid Date"/raw ISO
  const invalid = readDistHtml('שדות-לא-תקינים/index.html');
  assertEqual(h1Texts(invalid)[0], 'עמוד עם שדות לא תקינים', 'invalid-fields h1');
  assertNotIncludes(invalid, 'Invalid Date', 'must never render Invalid Date');
  assertNotIncludes(invalid, '2027-02-30', 'must never render the impossible date');
  assertNotIncludes(invalid, '<time', 'invalid date dropped');
  assertNotIncludes(invalid, '<figure', 'invalid cover dropped');
  assertIncludes(invalid, 'עמוד שהתאריך, הסדר, תמונת השער ותיאור התמונה בו פגומים', 'body still rendered');

  // missing title → folder name; numeric order/date still work
  const noTitle = readDistHtml('בלי-כותרת/index.html');
  assertEqual(h1Texts(noTitle), ['בלי-כותרת'], 'missing title falls back to folder name');
  assertIncludes(noTitle, '<time datetime="2027-01-15">15 בינואר 2027</time>', 'valid date with Hebrew long format');

  // no frontmatter at all → still a page; body h1 is demoted to h2
  const noFm = readDistHtml('בלי-frontmatter/index.html');
  assertEqual(h1Texts(noFm), ['בלי-frontmatter'], 'page without frontmatter gets folder-name h1');
  assertMatch(noFm, /<h2[^>]*>כותרת מרקדאון שהופכת לרמה 2<\/h2>/, 'markdown h1 demoted to h2');
  assertIncludes(noFm, '<a href="/test-repo/">קישור לעמוד הבית</a>', 'markdown link in no-frontmatter page gets base');
  assertEqual(checkHeadings(noFm), [], 'no-frontmatter page heading structure');

  // geresh/gershayim in title text, folder with gershayim → route without them
  const gershayim = readDistHtml('צהל/index.html');
  assertEqual(h1Texts(gershayim)[0], `ועדת "תרבות" וג'ון`, 'quotes and geresh preserved in title text');
  // Markdown typography may turn straight quotes into curly ones; the letters must stay together.
  assertMatch(stripTags(gershayim), /צה["”]ל/, 'gershayim/quote preserved inside the body text');
  assertIncludes(gershayim, '<time datetime="2027-01-10">10 בינואר 2027</time>', 'date for צהל page');
  assert(!distHas('צה״ל') && !distHas('צה"ל'), 'folder with gershayim must not appear literally in dist URLs');

  // spaces in file names → hyphens in the URL
  const spaced = readDistHtml('מדריך-למתחילים/index.html');
  assertEqual(h1Texts(spaced).length, 1, 'spaced file page built');
  assertEqual(h1Texts(spaced)[0], 'מדריך למתחילים', 'spaced file title');

  // unknown extra frontmatter fields don't break the build and aren't rendered
  const unknown = readDistHtml('שדות-לא-מוכרים/index.html');
  assertEqual(h1Texts(unknown)[0], 'שדות לא מוכרים', 'unknown fields page');
  assertNotIncludes(unknown, 'נשמר בקובץ גם אם הטופס לא מכיר אותו', 'unknown field values are not rendered as page data');
  const unknownSource = fs.readFileSync(path.join(ROOT, 'tests/fixtures/tolerance/pages/שדות לא מוכרים/index.md'), 'utf8');
  assertIncludes(unknownSource, 'legacyField: "נשמר בקובץ גם אם הטופס לא מכיר אותו"', 'unknown key stays in the source file');
  assertIncludes(unknownSource, 'customList:', 'unknown list key stays in the source file');

  // depth 4: three generated folder-only pages on the way down
  for (const [route, h1] of [
    ['רמה-1', 'רמה-1'],
    ['רמה-1/רמה-2', 'רמה-2'],
    ['רמה-1/רמה-2/רמה-3', 'רמה-3'],
  ]) {
    const html = readDistHtml(route + '/index.html');
    assertEqual(h1Texts(html), [h1], `folder-only h1 for ${route}`);
    assertIncludes(html, 'עדיין לא נכתב תוכן לעמוד התיקייה הזה', `folder-only note for ${route}`);
    assertEqual(checkHeadings(html), [], `folder-only heading structure for ${route}`);
  }
  assertIncludes(readDistHtml('רמה-1/index.html'), 'href="/test-repo/רמה-1/רמה-2/"', 'rama-1 links to rama-2');
  assertIncludes(readDistHtml('רמה-1/רמה-2/index.html'), 'href="/test-repo/רמה-1/רמה-2/רמה-3/"', 'rama-2 links to rama-3');
  assertIncludes(readDistHtml('רמה-1/רמה-2/רמה-3/index.html'), 'href="/test-repo/רמה-1/רמה-2/רמה-3/רמה-4/"', 'rama-3 links to rama-4');
  const deep = readDistHtml('רמה-1/רמה-2/רמה-3/רמה-4/index.html');
  assertEqual(h1Texts(deep), ['רמה 4 (עומק ארבע)'], 'depth-4 page h1');
  const crumb = /<nav aria-label="פירורי לחם">([\s\S]*?)<\/nav>/.exec(deep);
  assertEqual((crumb[1].match(/<li\b/g) || []).length, 5, 'depth-4 breadcrumb has 5 items');

  // folder without index.md: generated page, child reachable
  const folderOnly = readDistHtml('תיקייה-בלי-עמוד/index.html');
  assertEqual(h1Texts(folderOnly), ['תיקייה-בלי-עמוד'], 'folder-only page h1 = folder name');
  assertIncludes(folderOnly, 'עדיין לא נכתב תוכן לעמוד התיקייה הזה', 'folder-only notice');
  assertIncludes(folderOnly, 'href="/test-repo/תיקייה-בלי-עמוד/בן/"', 'folder-only page links to its child');
  const child = readDistHtml('תיקייה-בלי-עמוד/בן/index.html');
  assertEqual(h1Texts(child), ['בן בתוך תיקייה בלי index.md'], 'child of folder-only page still reachable');
  // the deep-only folder pages are linked from the tree even though there are no index.md files
  const drawer = drawerHtml(folderOnly);
  assertIncludes(drawer, 'href="/test-repo/רמה-1/רמה-2/רמה-3/רמה-4/"', 'generated folder nodes appear in the drawer');
});

await t.test('tolerance fixtures: menu sorting uses order first, then Hebrew label', async () => {
  const labels = drawerLabels(readDistHtml('index.html'));
  assertEqual(labels, [
    'בית',
    'בלי-כותרת', // order 2.5
    `ועדת "תרבות" וג'ון`, // order 9
    'בלי-frontmatter',
    'מדריך למתחילים',
    'עמוד עם שדות לא תקינים',
    'עמוד עם שדות ריקים',
    'רמה-1',
    'רמה-2',
    'רמה-3',
    'רמה 4 (עומק ארבע)',
    'שדות לא מוכרים',
    'תיקייה-בלי-עמוד',
    'בן בתוך תיקייה בלי index.md',
    'יצירת קשר',
  ], 'drawer order for tolerance fixture (ordered items first, then Hebrew localeCompare)');
});

/* ------------------------------------------------------------------ */
/* 4. Missing site files → fallbacks                                   */
/* ------------------------------------------------------------------ */
await t.test('missing settings/home/contact files render fallbacks instead of crashing', async () => {
  const r = runBuild({ PAGES_DIR: 'tests/fixtures/tolerance/pages', SITE_DIR: 'tests/fixtures/empty-site', BASE_PATH: undefined, SITE_URL: undefined });
  assertEqual(r.status, 0, `empty-site build failed\n${r.output.slice(-4000)}`);
  assertMatch(r.output, crawlLine('/'), 'empty-site crawl');
  const home = readDistHtml('index.html');
  assertEqual(h1Texts(home), ['ברוכים הבאים'], 'home fallback title');
  assertIncludes(home, '<title>אתר המידע שלנו</title>', 'settings fallback site title');
  assertMatch(home, /<meta name="description" content="מידע שימושי ומעודכן בעברית">/, 'settings fallback description');
  assertNotIncludes(home, 'og:image', 'no og:image when settings.ogImage is missing');
  const contact = readDistHtml('contact/index.html');
  assertEqual(h1Texts(contact), ['יצירת קשר'], 'contact fallback title');
  assertIncludes(contact, 'עדיין לא הוזנו פרטי קשר', 'contact fallback message');
  assertNotIncludes(contact, 'href="mailto:', 'no mailto card without email');
  assertNotIncludes(contact, 'href="tel:', 'no tel card without phone');
  assertEqual(checkHeadings(home), [], 'home fallback headings');
  assertEqual(checkHeadings(contact), [], 'contact fallback headings');
});

/* ------------------------------------------------------------------ */
/* 5. Draft fixture                                                    */
/* ------------------------------------------------------------------ */
await t.test('draft fixtures: any draft value other than false/empty hides the page everywhere', async () => {
  const r = runBuild({ PAGES_DIR: 'tests/fixtures/draft/pages', SITE_DIR: fixtureSite, BASE_PATH: undefined, SITE_URL: undefined });
  assertCleanBuild(r, 'draft fixture');
  assertMatch(r.output, /route-guard: 8 content files checked/, 'draft fixture file count');
  assertEqual(listHtml().sort(), [
    '404.html', 'contact/index.html', 'index.html',
    'גלוי/index.html', 'הורה/index.html', 'הורה/ילד-גלוי/index.html',
  ], 'only published pages are built');
  const texts = listTextFiles();
  const tokens = [
    'DRAFT-CHILD-TOKEN-91', 'DRAFT-TRUE-TOKEN-55', 'DRAFT-STRING-TOKEN-66', 'DRAFT-ZERO-TOKEN-77', 'DRAFT-OLD-TOKEN-88',
    'ילד בטיוטה', 'עמוד בטיוטה אחת', 'עמוד עם draft במחרוזת', 'עמוד עם draft אפס', 'עמוד ישן בטיוטה',
  ];
  for (const { rel, content } of texts) {
    for (const token of tokens) assertNotIncludes(content, token, `draft content leaked in ${rel}`);
  }
  for (const { rel, content } of texts) assertNotIncludes(content, 'ילד-בטיוטה', `draft route leaked in ${rel}`);
  for (const dir of ['טיוטה-אחת', 'טיוטה-מחרוזת', 'טיוטה-אפס', 'ישן', 'הורה/ילד-בטיוטה']) {
    assert(!distHas(dir), `draft route folder must not exist: ${dir}`);
  }
  // public neighbours still work and are linked
  assertIncludes(readDistHtml('הורה/ילד-גלוי/index.html'), 'PUBLIC-CHILD-TOKEN-17', 'published child token');
  assertIncludes(readDistHtml('גלוי/index.html'), 'PUBLIC-OK-TOKEN-33', 'published page token');
  const parent = readDistHtml('הורה/index.html');
  assertIncludes(parent, 'href="/הורה/ילד-גלוי/"', 'parent links to published child');
  const cardTitles = [...parent.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => stripTags(m[1]));
  assertEqual(cardTitles, ['ילד מפורסם'], 'parent lists only the published child');
  assertEqual(sitemapPaths(SITE, '/').sort(), ['/', '/contact/', '/גלוי/', '/הורה/', '/הורה/ילד-גלוי/'], 'sitemap contains only published pages');
  const drawer = drawerLabels(parent);
  // הורה has order 1, so it comes before גלוי (no order); labels are titles, never file names.
  assertEqual(drawer, ['בית', 'עמוד אם (פורסם)', 'ילד מפורסם', 'עמוד גלוי', 'יצירת קשר'], 'drawer lists only published pages');
  // "draft: false" page is published; home recent cards exclude every draft
  const home = readDistHtml('index.html');
  const idx = home.indexOf('id="recent-heading"');
  const section = home.slice(idx, home.indexOf('</section>', idx));
  assertIncludes(section, 'עמוד אם (פורסם)', 'published parent appears in recent cards');
  assertNotIncludes(section, 'טיוטה', 'no draft appears in recent cards');
});

/* ------------------------------------------------------------------ */
/* 6. Security fixture                                                 */
/* ------------------------------------------------------------------ */
await t.test('security fixtures: script/event handlers/javascript: stripped; raw <img> rewritten with base', async () => {
  const r = runBuild({ PAGES_DIR: 'tests/fixtures/security/pages', SITE_DIR: fixtureSite, BASE_PATH: '/test-repo/', SITE_URL: SITE });
  assertCleanBuild(r, 'security fixture');
  const html = readDistHtml('בדיקת-אבטחה/index.html');
  const main = mainHtml(html);
  // The rendered Markdown body is the last <div class="prose …"> before </article> (template icons
  // such as breadcrumb chevrons live outside it and are trusted Astro markup).
  const body = /<div class="prose[^"]*"[^>]*>([\s\S]*)<\/div><\/article>/.exec(main)?.[1];
  assert(body, 'rendered Markdown body not found');
  // only the drawer script remains in the whole document
  assertEqual((html.match(/<script\b/g) || []).length, 1, 'exactly one <script> (the drawer script) may remain');
  assertMatch(html, /<script type="module">[^<]*menu-toggle[^<]*<\/script>/, 'the remaining script is the drawer script');
  assertNotIncludes(html, 'alert(', 'no injected alert() may survive anywhere');
  // dangerous elements gone from the rendered Markdown body
  for (const tag of ['script', 'iframe', 'svg', 'form', 'input', 'button', 'style', 'noscript']) {
    assertNotMatch(body, new RegExp(`<${tag}\\b`, 'i'), `<${tag}> must not survive in the rendered body`);
  }
  for (const token of ['XSS_SCRIPT', 'XSS_ONERROR', 'XSS_ONERROR2', 'XSS_CLICK', 'XSS_JS', 'XSS_JS2', 'XSS_JS3', 'XSS_IFRAME', 'XSS_SVG', 'XSS_FORM', 'XSS_NOSCRIPT', 'XSS_BDI']) {
    assertNotIncludes(html, token, `injection token ${token} must not appear`);
  }
  // no event handler attributes, no style attributes, no javascript: URLs in attributes
  assertNotMatch(body, /\son[a-z]+\s*=/i, 'no event handler attributes in the rendered body');
  assertNotMatch(body, /\sstyle\s*=/i, 'no style attributes in the rendered body');
  assertNotMatch(html, /\s(?:href|src|action|formaction|xlink:href)\s*=\s*["']?\s*(?:javascript|vbscript|data):/i, 'no javascript:/data: URLs in attributes');
  assertNotIncludes(body, 'color:red', 'removed style value');
  // javascript: links keep their text but lose the href
  assertMatch(body, /<a>קישור זדוני<\/a>/, 'javascript: link text kept without href');
  assertMatch(body, /<a>קישור מרקדאון זדוני<\/a>/, 'markdown javascript: link text kept without href');
  assertMatch(body, /<a>עוד קישור<\/a>/, 'mixed-case javascript: link text kept without href');
  // allowed markup and links survive
  assertIncludes(body, '<b>הדגשה מותרת</b>', 'safe inline HTML survives');
  // <bdi dir="ltr"> is required by spec §7 for LTR isolation of phone/email/URL tokens.
  assertIncludes(body, '<bdi dir="ltr">050-5172128</bdi>', 'bdi dir=ltr preserved for phone token');
  // The email is GFM-autolinked inside the bdi; the onclick handler must be stripped.
  assertIncludes(body, '<bdi dir="ltr"><a href="mailto:ora.balber@mail.huji.ac.il">ora.balber@mail.huji.ac.il</a></bdi>', 'bdi dir=ltr preserved for email token and event handler stripped');
  assertIncludes(body, '<a href="https://example.org/raw" rel="noopener noreferrer">קישור חיצוני גולמי</a>', 'raw external link gets rel');
  assertMatch(body, /<div>טקסט בתוך div<\/div>/, 'div kept, attributes removed');
  assertIncludes(body, '<details><summary>כותרת מתקפלת מותרת</summary><p>תוכן פנימי מותר</p></details>', 'details/summary allowed');
  // images: raw <img> with root-relative src is rewritten with base and loses onerror
  const rawImg = /<img src="\/test-repo\/uploads\/hero-sample\.webp" alt="תמונה גולמית עם base"[^>]*>/.exec(body);
  assert(rawImg, 'raw <img src="/uploads/..."> must be kept and prefixed with base');
  assertIncludes(rawImg[0], 'loading="lazy"', 'raw image gets loading=lazy');
  assertIncludes(rawImg[0], 'decoding="async"', 'raw image gets decoding=async');
  assertNotIncludes(rawImg[0].toLowerCase(), 'onerror', 'onerror removed from raw image');
  const extImg = /<img src="https:\/\/example\.org\/x\.png" alt="תמונה חיצונית"[^>]*>/.exec(body);
  assert(extImg, 'external raw image without base-eligible src must be kept safely');
  assertNotIncludes(extImg[0].toLowerCase(), 'onerror', 'onerror removed from external raw image');
  assertMatch(body, /<img src="\/test-repo\/uploads\/body-sample\.webp" alt="תמונת מרקדאון פנימית"[^>]*>/, 'markdown image prefixed with base');
  assertMatch(body, /<a href="\/test-repo\/contact\/">קישור פנימי ליצירת קשר<\/a>/, 'markdown internal link prefixed with base');
  assertIncludes(html, '<img src="/test-repo/uploads/cover-about.webp" alt="איור דוגמה לתמונת השער"', 'cover image prefixed with base');
  assertEqual(checkHeadings(html), [], 'security page heading structure');
});

/* ------------------------------------------------------------------ */
/* 7. Failure fixtures                                                 */
/* ------------------------------------------------------------------ */
await t.test('collision fixtures fail the build with Hebrew+English message naming both files', async () => {
  const r = runBuild({ PAGES_DIR: 'tests/fixtures/collision/pages', SITE_DIR: fixtureSite, BASE_PATH: undefined, SITE_URL: undefined });
  assert(r.status !== 0, 'collision fixture must fail the build');
  assertEqual(r.status, 1, `route guard should exit with code 1, got ${r.status}`);
  assertIncludes(r.output, 'route-collision', 'collision error code');
  assertIncludes(r.output, 'tests/fixtures/collision/pages/צוות.md', 'names the single-file page');
  assertIncludes(r.output, 'tests/fixtures/collision/pages/צוות/index.md', 'names the folder page');
  assertIncludes(r.output, '/צוות/', 'names the colliding route');
  assertIncludes(r.output, 'tests/fixtures/collision/pages/בלוג/Hello World.md', 'names the spaced file');
  assertIncludes(r.output, 'tests/fixtures/collision/pages/בלוג/hello-world.md', 'names the hyphenated file');
  assertIncludes(r.output, '/בלוג/hello-world/', 'names the normalized colliding route');
  assertIncludes(r.output, 'התנגשות בכתובת עמוד', 'Hebrew explanation');
  assertIncludes(r.output, 'route collision', 'English explanation');
  assertIncludes(r.output, 'בעברית:', 'Hebrew summary line');
  assertIncludes(r.output, 'English:', 'English summary line');
  assertIncludes(r.output, 'route-guard: 2 content problem(s) found', 'reports both collisions');
  assertNotIncludes(r.output, 'page(s) built', 'build must stop before generating pages');
  assert(!fs.existsSync(path.join(DIST, 'index.html')), 'no site may be emitted from a failed build');
});

await t.test('reserved-name fixtures fail the build naming each offending file (contact, 404, uploads, _private, root index)', async () => {
  const r = runBuild({ PAGES_DIR: 'tests/fixtures/reserved/pages', SITE_DIR: fixtureSite, BASE_PATH: undefined, SITE_URL: undefined });
  assertEqual(r.status, 1, `reserved fixture should exit 1, got ${r.status}`);
  for (const file of ['404/index.md', '_private/index.md', 'contact/index.md', 'uploads/תמונה.md', 'index.md']) {
    assertIncludes(r.output, `tests/fixtures/reserved/pages/${file}`, `names reserved file ${file}`);
  }
  for (const route of ['"/404/"', '"/_private/"', '"/contact/"', '"/"', '"/uploads/תמונה/"']) {
    assertIncludes(r.output, route, `names reserved route ${route}`);
  }
  assertIncludes(r.output, 'שם שמור', 'Hebrew explanation');
  assertIncludes(r.output, 'reserved', 'English explanation');
  assertIncludes(r.output, 'route-guard: 5 content problem(s) found', 'reports all five reserved names');
  assertNotIncludes(r.output, 'page(s) built', 'build must stop before generating pages');
});

/* ------------------------------------------------------------------ */
/* 8. Leave dist/ as a clean base "/" build of the real site           */
/* ------------------------------------------------------------------ */
await t.test('final: real site builds clean with base "/" and leaves dist ready', async () => {
  const r = runBuild({ PAGES_DIR: undefined, SITE_DIR: undefined, BASE_PATH: undefined, SITE_URL: undefined });
  assertCleanBuild(r, 'final real site base /');
  assertMatch(r.output, crawlLine('/'), 'final crawl');
  // All 11 clinic pages are published (draft:false) plus home, contact and 404.
  assertEqual(listHtml().length, 14, `final dist has 14 HTML files, got ${listHtml().join(', ')}`);
  for (const rel of [
    'index.html', 'contact/index.html', '404.html',
    'אודות/index.html', 'אודות/הצוות-שלנו/index.html', 'אודות/מסגרת-משפטית-ותרומות/index.html',
    'שירותים/index.html', 'שירותים/מרפאות-ותחומים/index.html', 'שירותים/מידע-למטופלים/index.html',
    'השכלה-ועדכונים/index.html', 'השכלה-ועדכונים/קורס-חולים-שקופים/index.html',
    'השכלה-ועדכונים/הכשרת-מתורגמנים-רפואיים/index.html',
    'הגעה-והתנדבות/index.html', 'הגעה-והתנדבות/הגעה-להדסה-עין-כרם/index.html',
  ]) {
    assert(distHas(rel), `missing published clinic page: ${rel}`);
  }
  assert(!distHas('טיוטה-לדוגמה'), 'seed draft must not exist in real dist');
  const allText = listTextFiles().map(({ content }) => content).join('\n');
  for (const needle of ['לרעך כמוך', 'Lereacha Kamocha', 'thyneighborhadassah@gmail.com',
    'communityclinic@hadassah.org.il', '16:00–19:00', 'הדסה עין כרם']) {
    assertIncludes(allText, needle, `real dist must contain ${needle}`);
  }
  for (const needle of ['example.invalid', '050-000-0000', 'שם האתר שלכם', 'אתר הדוגמה',
    'Thy Neighbor Clinic', 'הערה לאימות', 'הערה לבדיקה לפני פרסום']) {
    assertNotIncludes(allText, needle, `placeholder/verification text leaked into real dist: ${needle}`);
  }
  const contactHtml = readDistHtml('contact/index.html');
  assertMatch(contactHtml, /href="mailto:thyneighborhadassah@gmail\.com"/, 'contact mailto 1');
  assertMatch(contactHtml, /href="mailto:communityclinic@hadassah\.org\.il"/, 'contact mailto 2');
  assertNotIncludes(contactHtml, 'href="tel:', 'contact page must not show a phone card');
});

function listFilesUnderDist() {
  const out = [];
  const walk = (dir, prefix) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
      else out.push(rel);
    }
  };
  walk(DIST, '');
  return out;
}

t.finish();
