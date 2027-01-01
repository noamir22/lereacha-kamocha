// Browser acceptance tests (Playwright + installed Chrome/Edge, headless) for §11 "Experience".
// Serves the built dist/ locally: first a base "/" build, then a base "/test-repo/" build.
// The deployed-site deep-URL 404 check is approximated locally with a 404.html fallback; the real
// GitHub Pages deployment check is NOT RUN here (see BUILD_REPORT.md).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import {
  ROOT, DIST, createSuite, assert, assertEqual, assertIncludes, runBuild, sleep,
} from './harness.mjs';

const t = createSuite('Browser (e2e) tests');
const SITE = 'https://example.github.io';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function startServer(distDir, base) {
  const root = path.resolve(distDir);
  const server = http.createServer((req, res) => {
    try {
      const pathname = new URL(req.url, 'http://local.invalid').pathname;
      if (base !== '/') {
        if (pathname === base.slice(0, -1)) {
          res.writeHead(301, { Location: base });
          res.end();
          return;
        }
        if (!pathname.startsWith(base)) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('outside base: ' + pathname);
          return;
        }
      }
      let decoded;
      try {
        decoded = decodeURIComponent(pathname);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end('bad encoding');
        return;
      }
      const rel = base === '/' ? decoded.slice(1) : decoded.slice(base.length);
      let file = path.resolve(root, rel);
      if (file !== root && !file.startsWith(root + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('forbidden');
        return;
      }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
        // GitHub Pages serves 404.html for unknown paths, with HTTP status 404.
        const nf = path.join(root, '404.html');
        res.writeHead(404, { 'Content-Type': TYPES['.html'] });
        res.end(fs.readFileSync(nf));
        return;
      }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end(String(error));
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        url: `http://127.0.0.1:${port}`,
        // Close even if a browser keep-alive socket is still open: force-close connections and
        // never wait longer than 1.5 s for the callback.
        close: () =>
          new Promise((done) => {
            let finished = false;
            const finish = () => {
              if (finished) return;
              finished = true;
              done();
            };
            server.close(finish);
            server.closeAllConnections?.();
            setTimeout(finish, 1500).unref?.();
          }),
      });
    });
  });
}

async function launchBrowser() {
  const errors = [];
  for (const channel of ['chrome', 'msedge']) {
    try {
      const browser = await chromium.launch({ channel, headless: true });
      return { browser, channel };
    } catch (error) {
      errors.push(`${channel}: ${String(error?.message ?? error).split('\n')[0]}`);
    }
  }
  // Fall back to Playwright's bundled Chromium (e.g. Linux CI without Chrome/Edge).
  try {
    const browser = await chromium.launch({ headless: true });
    return { browser, channel: 'chromium (bundled)' };
  } catch (error) {
    errors.push(`bundled chromium: ${String(error?.message ?? error).split('\n')[0]}`);
  }
  throw new Error(`Could not launch Chrome/Edge or bundled Chromium via Playwright:\n  ${errors.join('\n  ')}`);
}

/** Record failed requests and HTTP >= 400 responses (other than ones we expect). */
function watch(page) {
  const bad = [];
  page.on('requestfailed', (req) => bad.push(`requestfailed ${req.url()} ${req.failure()?.errorText ?? ''}`));
  page.on('response', (res) => {
    if (res.status() >= 400) bad.push(`HTTP ${res.status()} ${res.url()}`);
  });
  page.on('pageerror', (err) => bad.push(`pageerror ${err.message}`));
  return bad;
}

const enc = (route) => encodeURI(route);

/**
 * Scroll through the page so lazy-loaded images start loading, wait (max 5 s each) for every
 * <img> to finish, then report src/ok for each.
 */
async function loadAllImages(page) {
  return page.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const list = [...document.images];
    for (const img of list) {
      img.scrollIntoView({ block: 'center' });
      await wait(80);
      if (!img.complete) {
        await Promise.race([
          new Promise((resolve) => {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
          }),
          wait(5000),
        ]);
      }
    }
    window.scrollTo(0, 0);
    return list.map((img) => ({ src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0 }));
  });
}

/** Close a Playwright context/browser or local server, but never hang the whole suite on it. */
async function closeBounded(label, target, ms = 8000) {
  let timer;
  try {
    await Promise.race([
      Promise.resolve().then(() => target.close()),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
      }),
    ]);
  } catch (error) {
    console.error(`  warning: closing ${label} failed: ${error?.message ?? error}`);
  } finally {
    clearTimeout(timer);
  }
}

let browser;

try {
  /* ================================================================ */
  /* Phase 1 — base "/"                                               */
  /* ================================================================ */
  // Browser phases run against the seed-site fixture (rich published tree); the real
  // published clinic site is covered by acceptance; the final rebuild restores the real site dist/.
  const build1 = runBuild({ PAGES_DIR: 'tests/fixtures/seed-site/pages', SITE_DIR: 'tests/fixtures/seed-site/site', BASE_PATH: undefined, SITE_URL: undefined });
  assertEqual(build1.status, 0, `base "/" build failed:\n${build1.output.slice(-3000)}`);
  const server1 = await startServer(DIST, '/');
  const launched = await launchBrowser();
  browser = launched.browser;
  console.log(`  (browser: ${launched.channel} ${browser.version()})`);

  const mobile = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1 });
  const mpage = await mobile.newPage();
  const mBad = watch(mpage);

  await t.test('360px: home is RTL Hebrew, readable, no horizontal overflow, hamburger at the right', async () => {
    const res = await mpage.goto(server1.url + '/', { waitUntil: 'load' });
    assertEqual(res.status(), 200, 'home status');
    assertEqual(await mpage.evaluate(() => document.documentElement.getAttribute('lang')), 'he', 'lang');
    assertEqual(await mpage.evaluate(() => document.documentElement.getAttribute('dir')), 'rtl', 'dir');
    assertEqual(await mpage.evaluate(() => getComputedStyle(document.body).direction), 'rtl', 'body direction');
    assert(await mpage.locator('h1').isVisible(), 'h1 visible');
    assertEqual((await mpage.locator('h1').innerText()).trim(), 'ברוכים הבאים לאתר הדוגמה', 'home h1 text');
    const overflow = await mpage.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    assert(overflow.sw <= overflow.iw + 1, `horizontal overflow at 360px: scrollWidth ${overflow.sw} > ${overflow.iw}`);
    const toggle = await mpage.locator('#menu-toggle').boundingBox();
    assert(toggle, 'hamburger must be rendered at 360px');
    assert(toggle.width >= 44 && toggle.height >= 44, `touch target too small: ${toggle.width}x${toggle.height}`);
    assert(toggle.x > 180, `hamburger must sit at the logical start (right side in RTL), x=${toggle.x}`);
    assert(!(await mpage.locator('nav[aria-label="ניווט ראשי"]').isVisible()), 'desktop nav must be hidden at 360px');
    assertEqual(await mpage.locator('#menu-toggle').getAttribute('aria-label'), 'פתח תפריט', 'toggle aria-label');
    assertEqual(await mpage.locator('#menu-toggle').getAttribute('aria-expanded'), 'false', 'toggle aria-expanded');
    assertEqual(await mpage.locator('#site-drawer').getAttribute('inert'), '', 'closed drawer is inert');
    const vis = await mpage.evaluate(() => getComputedStyle(document.getElementById('site-drawer')).visibility);
    assertEqual(vis, 'hidden', 'closed drawer is hidden');
    // skip link is the first focusable element
    await mpage.keyboard.press('Tab');
    assertEqual(await mpage.evaluate(() => document.activeElement?.textContent?.trim()), 'דלג לתוכן הראשי', 'first Tab reaches the skip link');
    // the skip link moves focus to main
    await mpage.keyboard.press('Enter');
    assertEqual(await mpage.evaluate(() => document.activeElement?.id), 'main-content', 'skip link targets #main-content');
  });

  await t.test('360px: drawer slides from the right, traps focus, sets background inert', async () => {
    await mpage.locator('#menu-toggle').click();
    assertEqual(await mpage.locator('#drawer-root').getAttribute('data-open'), 'true', 'drawer root open');
    assertEqual(await mpage.locator('#menu-toggle').getAttribute('aria-expanded'), 'true', 'toggle aria-expanded true');
    assertEqual(await mpage.locator('#menu-toggle').getAttribute('aria-label'), 'סגור תפריט', 'toggle label switches to close');
    assertEqual(await mpage.locator('#site-drawer').getAttribute('inert'), null, 'open drawer is not inert');
    assert(await mpage.locator('#site-drawer').isVisible(), 'drawer visible after opening');
    // wait for the slide transition to finish, then check geometry: pinned to the right edge
    await mpage.waitForFunction(() => {
      const box = document.getElementById('site-drawer').getBoundingClientRect();
      return Math.abs(box.right - window.innerWidth) <= 1.5 && box.left >= -0.5;
    }, null, { timeout: 3000 });
    const box = await mpage.locator('#site-drawer').boundingBox();
    assert(box.x < 100 && box.x + box.width >= 358, `drawer must slide in from the right edge: x=${box.x}, right=${box.x + box.width}`);
    assert(box.height >= 700, `drawer should be full height: ${box.height}`);
    const inert = await mpage.evaluate(() => ({
      main: document.getElementById('main-content').inert,
      footer: document.getElementById('site-footer').inert,
      brand: document.querySelector('header a[data-inert-when-menu-open]').inert,
      desktopNav: document.querySelector('nav[aria-label="ניווט ראשי"]').inert,
      bodyOverflow: getComputedStyle(document.documentElement).overflow,
    }));
    assertEqual(inert, { main: true, footer: true, brand: true, desktopNav: true, bodyOverflow: 'hidden' }, 'background must be inert while the drawer is open');
    assertEqual(await mpage.evaluate(() => document.activeElement?.id), 'drawer-close', 'focus moves into the drawer (close button)');
  });

  await t.test('360px: focus stays trapped in the drawer (Tab and Shift+Tab wrap around)', async () => {
    const inside = () => mpage.evaluate(() => document.getElementById('site-drawer').contains(document.activeElement));
    // Shift+Tab from the first control wraps to the last link in the drawer.
    await mpage.keyboard.press('Shift+Tab');
    assert(await inside(), 'Shift+Tab from first must wrap to the last drawer item');
    const last = await mpage.evaluate(() => ({
      text: document.activeElement?.textContent?.trim(),
      href: document.activeElement?.getAttribute('href'),
    }));
    assert(last.href === '/contact/', `last drawer item should be the contact link, got ${JSON.stringify(last)}`);
    // Tab from the last wraps back to the first control.
    await mpage.keyboard.press('Tab');
    assert(await inside(), 'Tab from last must wrap to the first drawer item');
    assertEqual(await mpage.evaluate(() => document.activeElement?.id), 'drawer-close', 'wrap goes back to close button');
    // Tab through 30 stops: focus never leaves the drawer.
    for (let i = 0; i < 30; i += 1) {
      await mpage.keyboard.press('Tab');
      assert(await inside(), `focus escaped the drawer after ${i + 1} Tabs`);
    }
  });

  await t.test('360px: Escape closes the drawer, clears inert and returns focus to the hamburger', async () => {
    await mpage.keyboard.press('Escape');
    assertEqual(await mpage.locator('#drawer-root').getAttribute('data-open'), 'false', 'drawer closed');
    assertEqual(await mpage.locator('#menu-toggle').getAttribute('aria-expanded'), 'false', 'aria-expanded false');
    assertEqual(await mpage.locator('#menu-toggle').getAttribute('aria-label'), 'פתח תפריט', 'label back to open');
    assertEqual(await mpage.locator('#site-drawer').getAttribute('inert'), '', 'drawer inert again');
    assertEqual(await mpage.evaluate(() => document.getElementById('main-content').inert), false, 'main not inert');
    assertEqual(await mpage.evaluate(() => document.getElementById('site-footer').inert), false, 'footer not inert');
    assertEqual(await mpage.evaluate(() => document.activeElement?.id), 'menu-toggle', 'focus returns to hamburger');
    await sleep(300);
    assertEqual(await mpage.evaluate(() => getComputedStyle(document.getElementById('site-drawer')).visibility), 'hidden', 'drawer hidden after transition');
  });

  await t.test('360px: backdrop click and the close button both close the drawer and restore focus', async () => {
    await mpage.locator('#menu-toggle').click();
    await mpage.waitForFunction(() => document.getElementById('drawer-root').dataset.open === 'true');
    await sleep(350);
    // The drawer covers the right 90vw; x=8 is on the dimmed backdrop to its left.
    await mpage.mouse.click(8, 500);
    assertEqual(await mpage.locator('#drawer-root').getAttribute('data-open'), 'false', 'backdrop click closes');
    assertEqual(await mpage.evaluate(() => document.activeElement?.id), 'menu-toggle', 'focus returns after backdrop close');
    await mpage.locator('#menu-toggle').click();
    await mpage.waitForFunction(() => document.getElementById('drawer-root').dataset.open === 'true');
    await mpage.locator('#drawer-close').click();
    assertEqual(await mpage.locator('#drawer-root').getAttribute('data-open'), 'false', 'close button closes');
    assertEqual(await mpage.evaluate(() => document.activeElement?.id), 'menu-toggle', 'focus returns after close button');
    assertEqual(mBad, [], 'no failed requests, 4xx/5xx or page errors on the home page');
  });

  await t.test('360px: tree auto-expands to the active page and marks it aria-current', async () => {
    await mpage.goto(server1.url + enc('/אודות/צוות/'), { waitUntil: 'load' });
    assertEqual((await mpage.locator('h1').innerText()).trim(), 'הצוות שלנו (דוגמה)', 'team page h1');
    await mpage.locator('#menu-toggle').click();
    await mpage.waitForFunction(() => document.getElementById('drawer-root').dataset.open === 'true');
    const open1 = await mpage.evaluate(() => [...document.querySelectorAll('#site-drawer details')].map((d) => ({
      open: d.open,
      summary: d.querySelector('summary')?.textContent?.trim(),
    })));
    assertEqual(open1.filter((d) => d.open), [{ open: true, summary: 'אודות (דוגמה)' }], 'on the team page only the אודות branch is open');
    assert(open1.length >= 4, 'the other branches exist but are collapsed');
    const active = mpage.locator('#site-drawer a[aria-current="page"]');
    assertEqual(await active.count(), 1, 'exactly one active link in the drawer');
    assertEqual((await active.innerText()).trim(), 'הצוות שלנו (דוגמה)', 'active drawer link text');
    assert(await active.isVisible(), 'active link is visible (its ancestors are expanded)');
    assertEqual(await active.getAttribute('href'), '/אודות/צוות/', 'active link href');
    assertEqual(await active.evaluate((el) => getComputedStyle(el).fontWeight), '700', 'active link is bold');
    await mpage.keyboard.press('Escape');

    await mpage.goto(server1.url + enc('/תוכניות/חוגים/צילום/'), { waitUntil: 'load' });
    await mpage.locator('#menu-toggle').click();
    await mpage.waitForFunction(() => document.getElementById('drawer-root').dataset.open === 'true');
    const open2 = await mpage.evaluate(() => [...document.querySelectorAll('#site-drawer details')].filter((d) => d.open).map((d) => d.querySelector('summary')?.textContent?.trim()));
    assertEqual(open2, ['תוכניות ופעילויות (דוגמה)', 'חוגים (דוגמה)'], 'both ancestors of the deep page are expanded');
    const active2 = mpage.locator('#site-drawer a[aria-current="page"]');
    assertEqual((await active2.innerText()).trim(), 'חוג צילום (דוגמה)', 'deep active link');
    assert(await active2.isVisible(), 'deep active link visible');
    // Closing the drawer and navigating from the tree works.
    await mpage.keyboard.press('Escape');
    await mpage.locator('#menu-toggle').click();
    await mpage.waitForFunction(() => document.getElementById('drawer-root').dataset.open === 'true');
    await mpage.locator('#site-drawer a.drawer-link', { hasText: 'שאלות נפוצות (דוגמה)' }).click();
    await mpage.waitForURL((url) => decodeURIComponent(url.pathname) === '/שאלות-נפוצות/');
    assertEqual((await mpage.locator('h1').innerText()).trim(), 'שאלות נפוצות (דוגמה)', 'navigated via drawer link');
  });

  await t.test('360px: contact cards show phone/email LTR with tel: and mailto: links; pages do not overflow', async () => {
    await mpage.goto(server1.url + enc('/contact/'), { waitUntil: 'load' });
    const tel = mpage.locator('a[href^="tel:"]');
    assertEqual(await tel.count(), 1, 'one tel link');
    assertEqual(await tel.getAttribute('href'), 'tel:+972500000000', 'tel href');
    assert(await tel.isVisible(), 'tel card visible');
    assertIncludes(await tel.innerText(), '050-000-0000', 'displayed phone keeps dashes');
    const telBdi = tel.locator('bdi');
    assertEqual(await telBdi.innerText(), '050-000-0000', 'phone shown inside <bdi>');
    assertEqual(await telBdi.evaluate((el) => getComputedStyle(el).direction), 'ltr', 'phone bdi direction ltr');
    const mail = mpage.locator('a[href^="mailto:"]');
    assertEqual(await mail.getAttribute('href'), 'mailto:info@example.invalid', 'mailto href');
    const mailBdi = mail.locator('bdi');
    assertEqual(await mailBdi.innerText(), 'info@example.invalid', 'email shown inside <bdi>');
    assertEqual(await mailBdi.evaluate((el) => getComputedStyle(el).direction), 'ltr', 'email bdi direction ltr');
    assertEqual(await mailBdi.getAttribute('dir'), 'ltr', 'email bdi dir attribute');
    const overflow = await mpage.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    assert(overflow.sw <= overflow.iw + 1, `contact page overflows at 360px: ${overflow.sw} > ${overflow.iw}`);
    await mpage.goto(server1.url + enc('/תוכניות/חוגים/צילום/'), { waitUntil: 'load' });
    const deepOverflow = await mpage.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    assert(deepOverflow.sw <= deepOverflow.iw + 1, `deep page overflows at 360px: ${deepOverflow.sw} > ${deepOverflow.iw}`);
  });

  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const dpage = await desktop.newPage();
  const dBad = watch(dpage);

  await t.test('desktop: top-level navigation is visible (not behind the hamburger) with active state', async () => {
    await dpage.goto(server1.url + '/', { waitUntil: 'load' });
    const nav = dpage.locator('nav[aria-label="ניווט ראשי"]');
    assert(await nav.isVisible(), 'desktop nav must be visible at 1280px');
    const links = await nav.locator('a').allInnerTexts();
    assertEqual(links.map((s) => s.trim()), [
      'בית', 'אודות (דוגמה)', 'תוכניות ופעילויות (דוגמה)', 'חדשות ועדכונים (דוגמה)', 'שאלות נפוצות (דוגמה)', 'מידע', 'יצירת קשר',
    ], 'desktop nav links');
    assertEqual(await nav.locator('a[aria-current="page"]').innerText(), 'בית', 'home is marked current');
    await dpage.goto(server1.url + enc('/אודות/צוות/'), { waitUntil: 'load' });
    assert(await nav.isVisible(), 'desktop nav still visible on inner page');
    assertEqual((await nav.locator('a[aria-current="true"]').innerText()).trim(), 'אודות (דוגמה)', 'active section is highlighted');
    assertEqual(await nav.locator('a[aria-current="page"]').count(), 0, 'no exact current link in desktop nav on inner page');
    // header site title links home
    assertEqual(await dpage.locator('header a[href="/"]').first().getAttribute('href'), '/', 'site title links home');
  });

  await t.test('desktop: breadcrumbs are RTL with decorative chevrons (no raw ">" characters)', async () => {
    await dpage.goto(server1.url + enc('/אודות/צוות/'), { waitUntil: 'load' });
    const crumb = dpage.locator('nav[aria-label="פירורי לחם"]');
    assert(await crumb.isVisible(), 'breadcrumbs visible');
    assertEqual(await crumb.locator('ol').evaluate((el) => getComputedStyle(el).direction), 'rtl', 'breadcrumb direction rtl');
    assertEqual((await crumb.locator('li').allInnerTexts()).map((s) => s.trim()), ['בית', 'אודות (דוגמה)', 'הצוות שלנו (דוגמה)'], 'breadcrumb items');
    const text = await crumb.innerText();
    assert(!/[<>]/.test(text), `breadcrumb text must not contain raw separator characters: ${JSON.stringify(text)}`);
    assertEqual(await crumb.locator('svg').count(), 2, 'two SVG chevrons');
    for (const svg of await crumb.locator('svg').all()) assertEqual(await svg.getAttribute('aria-hidden'), 'true', 'chevrons are aria-hidden');
    const boxes = await crumb.locator('li').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().x));
    assert(boxes[0] > boxes[boxes.length - 1], `first crumb (home) must be on the right in RTL: x=${boxes.join(', ')}`);
    await crumb.locator('a', { hasText: 'אודות (דוגמה)' }).click();
    await dpage.waitForURL((url) => decodeURIComponent(url.pathname) === '/אודות/');
    assertEqual((await dpage.locator('h1').innerText()).trim(), 'אודות (דוגמה)', 'breadcrumb link navigates');
    assertEqual(await dpage.locator('h1').evaluate((el) => getComputedStyle(el).direction), 'rtl', 'headings are RTL');
  });

  await t.test('desktop: Markdown lists, quotes, tables and mixed Hebrew/English/numbers render RTL', async () => {
    await dpage.goto(server1.url + '/', { waitUntil: 'load' });
    const prose = dpage.locator('.prose').first();
    assert(await prose.locator('table').isVisible(), 'table rendered');
    assertEqual(await prose.locator('table').evaluate((el) => getComputedStyle(el).direction), 'rtl', 'table direction rtl');
    const cells = (await prose.locator('table th').allInnerTexts()).map((s) => s.trim());
    assertEqual(cells, ['נושא', 'יום', 'שעה'], 'table headers');
    const firstRow = (await prose.locator('table tbody tr').first().locator('td').allInnerTexts()).map((s) => s.trim());
    assertEqual(firstRow, ['חוג צילום (דוגמה)', 'יום שלישי', '17:00'], 'table row text including a time token');
    assert(await prose.locator('blockquote').isVisible(), 'blockquote rendered');
    assert((await prose.locator('ul li').count()) >= 3, 'unordered list rendered with items');
    assert(await prose.locator('a[href^="https://he.wikipedia.org"]').isVisible(), 'external link rendered');
    assertEqual(await prose.locator('a[href^="https://he.wikipedia.org"]').getAttribute('rel'), 'noopener noreferrer', 'external link rel');
    const code = prose.locator('code').first();
    assertEqual(await code.evaluate((el) => getComputedStyle(el).direction), 'ltr', 'inline code is an LTR island');
    const imgOk = await loadAllImages(dpage);
    assert(imgOk.length >= 2 && imgOk.every((i) => i.ok), `all home images must load: ${JSON.stringify(imgOk)}`);
    assertEqual(dBad, [], 'no failed requests or page errors on home/team pages at desktop');
  });

  await t.test('360px without JavaScript: content is still readable, drawer stays closed', async () => {
    const noJs = await browser.newContext({ viewport: { width: 360, height: 740 }, javaScriptEnabled: false });
    const page = await noJs.newPage();
    await page.goto(server1.url + enc('/אודות/צוות/'), { waitUntil: 'load' });
    assert(await page.locator('h1').isVisible(), 'h1 visible without JS');
    assertEqual((await page.locator('h1').innerText()).trim(), 'הצוות שלנו (דוגמה)', 'h1 text without JS');
    const main = await page.locator('main').innerText();
    assertIncludes(main, 'הצוות שלנו', 'main content present without JS');
    assertIncludes(main, 'הצוות שלנו (דוגמה)', 'main content includes page title');
    assertEqual(await page.locator('main a[href="/אודות/"]').count() >= 1, true, 'breadcrumb/children links present without JS');
    const drawerState = await page.evaluate(() => {
      const drawer = document.getElementById('site-drawer');
      return { inert: drawer.hasAttribute('inert'), visibility: getComputedStyle(drawer).visibility, open: document.getElementById('drawer-root').dataset.open };
    });
    assertEqual(drawerState, { inert: true, visibility: 'hidden', open: 'false' }, 'without JS the drawer stays closed');
    await closeBounded('no-JS context', noJs);
  });

  await t.test('unknown deep URL (base "/"): HTTP 404 with the styled Hebrew 404 page and working links', async () => {
    const res = await mpage.goto(server1.url + enc('/לא-קיים/עמוד-עמוק-מאוד/'), { waitUntil: 'load' });
    assertEqual(res.status(), 404, 'unknown URL must answer 404');
    assertEqual((await mpage.locator('h1').innerText()).trim(), 'הדף שחיפשתם לא נמצא', '404 h1 text');
    assert(await mpage.locator('h1').isVisible(), '404 h1 visible');
    assertEqual(await mpage.locator('meta[name="robots"]').getAttribute('content'), 'noindex, follow', '404 robots meta');
    assert(mpage.url().includes(encodeURI('/לא-קיים/עמוד-עמוק-מאוד/')), '404 page keeps the requested URL');
    assert(await mpage.locator('a.btn-primary', { hasText: 'חזרה לעמוד הבית' }).isVisible(), '404 home button visible');
    assertEqual(await mpage.locator('a.btn-secondary').getAttribute('href'), '/contact/', '404 contact link href');
    await mpage.locator('a.btn-primary').click();
    await mpage.waitForURL(server1.url + '/');
    assertEqual((await mpage.locator('h1').innerText()).trim(), 'ברוכים הבאים לאתר הדוגמה', 'home link from 404 works');
  });

  await closeBounded('phase 1 mobile context', mobile);
  await closeBounded('phase 1 desktop context', desktop);
  await closeBounded('phase 1 server', server1);

  /* ================================================================ */
  /* Phase 2 — base "/test-repo/"                                     */
  /* ================================================================ */
  const build2 = runBuild({ PAGES_DIR: 'tests/fixtures/seed-site/pages', SITE_DIR: 'tests/fixtures/seed-site/site', BASE_PATH: '/test-repo/', SITE_URL: SITE });
  assertEqual(build2.status, 0, `base /test-repo/ build failed:\n${build2.output.slice(-3000)}`);
  const server2 = await startServer(DIST, '/test-repo/');

  await t.test('base /test-repo/: home loads with CSS, fonts and images under the base; drawer link navigates', async () => {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const page = await ctx.newPage();
    const bad = watch(page);
    const res = await page.goto(server2.url + '/test-repo/', { waitUntil: 'load' });
    assertEqual(res.status(), 200, 'home status under base');
    assertEqual(await page.locator('link[rel="stylesheet"]').getAttribute('href'), await page.evaluate(() => [...document.styleSheets].map((s) => new URL(s.href).pathname).find((p) => p.startsWith('/test-repo/_astro/'))), 'stylesheet loaded from under base');
    const fontFamily = await page.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily);
    assertIncludes(fontFamily, 'Heebo', 'self-hosted Heebo font is applied');
    const fontInfo = await page.evaluate(async () => {
      const faces = await Promise.race([
        document.fonts.load('700 32px Heebo', 'שלום'),
        new Promise((resolve) => setTimeout(() => resolve('TIMEOUT'), 5000)),
      ]);
      await Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 5000))]);
      if (faces === 'TIMEOUT') return 'TIMEOUT';
      return faces.map((f) => ({ family: f.family, status: f.status }));
    });
    assert(Array.isArray(fontInfo) && fontInfo.length > 0 && fontInfo.every((f) => f.status === 'loaded'), `Heebo font face loaded: ${JSON.stringify(fontInfo)}`);
    assertEqual(bad.filter((b) => /woff2/.test(b)), [], 'no font request failures');
    const images = await loadAllImages(page);
    assert(images.length >= 2 && images.every((i) => i.ok), `images must load under base: ${JSON.stringify(images)}`);
    assert(images.every((i) => i.src.startsWith('/test-repo/uploads/')), 'image src values carry the base');
    assertEqual(await page.locator('link[rel="icon"]').getAttribute('href'), '/test-repo/favicon.svg', 'favicon href carries base');
    // open the drawer and navigate through a tree link
    await page.locator('#menu-toggle').click();
    await page.waitForFunction(() => document.getElementById('drawer-root').dataset.open === 'true');
    await page.locator('#site-drawer summary a.drawer-link', { hasText: 'אודות (דוגמה)' }).click();
    await page.waitForURL((url) => decodeURIComponent(url.pathname) === '/test-repo/אודות/');
    assertEqual((await page.locator('h1').innerText()).trim(), 'אודות (דוגמה)', 'navigated under base');
    assertEqual(await page.locator('link[rel="stylesheet"]').evaluate((el) => new URL(el.href).pathname.startsWith('/test-repo/_astro/')), true, 'CSS still applied after navigation');
    const crumbHrefs = await page.locator('nav[aria-label="פירורי לחם"] a').evaluateAll((els) => els.map((el) => el.getAttribute('href')));
    assertEqual(crumbHrefs, ['/test-repo/'], 'breadcrumb home link carries base');
    assertEqual(bad, [], `no failed requests under base: ${bad.join(' | ')}`);
    await closeBounded('base home context', ctx);
  });

  await t.test('base /test-repo/: unknown deep URL returns the styled 404 with base-prefixed home/contact links', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const res = await page.goto(server2.url + enc('/test-repo/לא-קיים/עמוד-עמוק/'), { waitUntil: 'load' });
    assertEqual(res.status(), 404, 'deep unknown URL status under base');
    assertEqual((await page.locator('h1').innerText()).trim(), 'הדף שחיפשתם לא נמצא', '404 page rendered under base');
    assert(await page.locator('h1').isVisible(), '404 heading visible');
    const fontFamily = await page.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily);
    assertIncludes(fontFamily, 'Heebo', '404 page is styled (font applied)');
    assertEqual(await page.locator('a.btn-primary').getAttribute('href'), '/test-repo/', '404 home link carries base');
    assertEqual(await page.locator('a.btn-secondary').getAttribute('href'), '/test-repo/contact/', '404 contact link carries base');
    await page.locator('a.btn-secondary').click();
    await page.waitForURL(server2.url + '/test-repo/contact/');
    assertEqual((await page.locator('h1').innerText()).trim(), 'יצירת קשר', '404 contact link navigates under base');
    await closeBounded('base 404 context', ctx);
  });

  await t.test('base "/test-repo/": desktop nav, skip link and drawer work under the base', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const bad = watch(page);
    await page.goto(server2.url + '/test-repo/', { waitUntil: 'load' });
    const nav = page.locator('nav[aria-label="ניווט ראשי"]');
    assert(await nav.isVisible(), 'desktop nav visible under base');
    const hrefs = await nav.locator('a').evaluateAll((els) => els.map((el) => el.getAttribute('href')));
    assert(hrefs.every((h) => h.startsWith('/test-repo/')), `desktop nav hrefs must carry base: ${hrefs.join(', ')}`);
    assertEqual(await page.locator('.skip-link').getAttribute('href'), '#main-content', 'skip link unchanged');
    await nav.locator('a', { hasText: 'יצירת קשר' }).click();
    await page.waitForURL(server2.url + '/test-repo/contact/');
    assertEqual(await page.locator('a[href^="tel:"]').getAttribute('href'), 'tel:+972500000000', 'tel link works under base');
    assertEqual(bad, [], `no failed requests: ${bad.join(' | ')}`);
    await closeBounded('base desktop context', ctx);
  });

  await closeBounded('phase 2 server', server2);
} finally {
  if (browser) await closeBounded('browser', browser);
  // Always leave dist/ as a clean default (base "/") build, even if a test failed midway.
  try {
    const final = runBuild({ PAGES_DIR: undefined, SITE_DIR: undefined, BASE_PATH: undefined, SITE_URL: undefined });
    if (final.status !== 0) console.error('warning: final base "/" rebuild failed\n' + final.output.slice(-2000));
  } catch (error) {
    console.error('warning: final base "/" rebuild failed', error);
  }
}

t.finish();
