// Tiny dependency-free test harness + helpers shared by the acceptance tests.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function createSuite(title) {
  const results = [];
  return {
    async test(name, fn) {
      const started = Date.now();
      try {
        await fn();
        results.push({ name, ok: true, ms: Date.now() - started });
        console.log(`  ✓ ${name}`);
      } catch (error) {
        results.push({ name, ok: false, ms: Date.now() - started, error });
        console.log(`  ✖ ${name}`);
        console.log(String(error?.stack ?? error).split('\n').map((l) => '      ' + l).join('\n'));
      }
    },
    finish() {
      const failed = results.filter((r) => !r.ok);
      console.log(`\n${title}: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed.`);
      if (failed.length > 0) process.exitCode = 1;
      return failed.length === 0;
    },
  };
}

export function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function assertEqual(actual, expected, message) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${message}\n  expected: ${e}\n  actual:   ${a}`);
}

export function assertIncludes(haystack, needle, message) {
  if (!String(haystack).includes(needle)) {
    throw new Error(`${message}\n  missing: ${JSON.stringify(needle)}`);
  }
}

export function assertNotIncludes(haystack, needle, message) {
  if (String(haystack).includes(needle)) {
    throw new Error(`${message}\n  unexpectedly found: ${JSON.stringify(needle)}`);
  }
}

export function assertMatch(text, regex, message) {
  if (!regex.test(String(text))) {
    throw new Error(`${message}\n  pattern not found: ${regex}`);
  }
}

export function assertNotMatch(text, regex, message) {
  const m = regex.exec(String(text));
  if (m) {
    throw new Error(`${message}\n  pattern matched: ${regex}\n  at: ${JSON.stringify(String(text).slice(Math.max(0, m.index - 60), m.index + 120))}`);
  }
}

/** Build env: start from process.env, delete keys set to undefined, apply string overrides. */
export function buildEnv(overrides = {}) {
  const env = { ...process.env };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined || value === null) delete env[key];
    else env[key] = String(value);
  }
  return env;
}

/**
 * Remove generated Astro caches so each build starts from a clean state.
 * `node_modules/.astro` holds the content-layer data store: when a test switches PAGES_DIR /
 * SITE_DIR, Astro does not notice the env change and would merge old and new entries
 * ("multiple entries with the same slug"). CI and normal builds never switch these folders.
 */
export function cleanAstro() {
  for (const dir of ['.astro', path.join('node_modules', '.astro')]) {
    fs.rmSync(path.join(ROOT, dir), { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
  }
}

/**
 * Run `npm run build` (prebuild clean + astro build + postbuild crawl) in the project root.
 * @returns {{status:number, output:string}}
 */
export function runBuild(envOverrides = {}, options = {}) {
  if (options.fresh !== false) cleanAstro();
  // On Windows npm is a .cmd wrapper; run it through cmd.exe explicitly instead of `shell: true`
  // (Node 24 warns DEP0190 when shell: true is combined with an args array).
  const isWindows = process.platform === 'win32';
  const command = isWindows ? process.env.ComSpec || 'cmd.exe' : 'npm';
  const args = isWindows ? ['/d', '/s', '/c', 'npm run build'] : ['run', 'build'];
  const result = spawnSync(command, args, {
    cwd: ROOT,
    env: buildEnv(envOverrides),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  return { status: result.status ?? 1, output };
}

export function runNode(scriptRel, envOverrides = {}, args = []) {
  const result = spawnSync(process.execPath, [path.join(ROOT, scriptRel), ...args], {
    cwd: ROOT,
    env: buildEnv(envOverrides),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return { status: result.status ?? 1, output: `${result.stdout ?? ''}\n${result.stderr ?? ''}` };
}

export const DIST = path.join(ROOT, 'dist');

/** Every file under a directory (absolute paths), sorted. */
export function listFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) out.push(full);
    }
  };
  walk(dir);
  return out;
}

export const toPosix = (p) => p.split(path.sep).join('/');

/** Relative posix paths of every HTML file in dist. */
export function listHtml(distDir = DIST) {
  return listFiles(distDir)
    .filter((f) => f.toLowerCase().endsWith('.html'))
    .map((f) => toPosix(path.relative(distDir, f)));
}

export function listTextFiles(distDir = DIST) {
  const textExt = /\.(?:html|xml|css|js|mjs|json|txt|svg|map)$/i;
  return listFiles(distDir)
    .filter((f) => textExt.test(f))
    .map((f) => ({ rel: toPosix(path.relative(distDir, f)), content: fs.readFileSync(f, 'utf8') }));
}

/** True when a relative path exists in dist (file or directory). */
export function distHas(rel, distDir = DIST) {
  return fs.existsSync(path.join(distDir, ...rel.split('/')));
}

export function readDistHtml(rel, distDir = DIST) {
  const file = path.join(distDir, ...rel.split('/'));
  if (!fs.existsSync(file)) throw new Error(`dist file not found: ${rel}`);
  return fs.readFileSync(file, 'utf8');
}

export function readDist(rel, distDir = DIST) {
  const file = path.join(distDir, ...rel.split('/'));
  if (!fs.existsSync(file)) throw new Error(`dist file not found: ${rel}`);
  return fs.readFileSync(file, 'utf8');
}

export function decodeEntities(value) {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

export function stripTags(html) {
  return decodeEntities(String(html).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export function h1Texts(html) {
  return [...String(html).matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => stripTags(m[1]));
}

/** Heading levels in document order, e.g. [1,2,3,2]. */
export function headingLevels(html) {
  return [...String(html).matchAll(/<h([1-6])\b[^>]*>/gi)].map((m) => Number(m[1]));
}

/** Extract the inner HTML of <main ...> … </main>. */
export function mainHtml(html) {
  const m = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(html);
  if (!m) throw new Error('no <main> element found');
  return m[1];
}

/** Extract the inner HTML of the drawer <aside id="site-drawer"> … </aside>. */
export function drawerHtml(html) {
  const start = html.indexOf('<aside id="site-drawer"');
  if (start === -1) throw new Error('drawer not found');
  const end = html.indexOf('</aside>', start);
  return html.slice(start, end);
}

/** Anchor texts inside the drawer nav in document order (drawer links only). */
export function drawerLabels(html) {
  const drawer = drawerHtml(html);
  const labels = [];
  const re = /<a\b([^>]*\bclass="[^"]*\bdrawer-link\b[^"]*"[^>]*)>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(drawer))) labels.push(stripTags(m[2]));
  return labels;
}

/** All <loc> values of a sitemap file. */
export function sitemapLocs(fileName = 'sitemap-0.xml', distDir = DIST) {
  const xml = readDist(fileName, distDir);
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

/** Sitemap URLs decoded to readable paths. */
export function sitemapPaths(site, base, fileName = 'sitemap-0.xml', distDir = DIST) {
  const prefix = site + (base === '/' ? '/' : base);
  return sitemapLocs(fileName, distDir).map((loc) => {
    if (!loc.startsWith(prefix)) return `!!NOT-UNDER-PREFIX!! ${loc}`;
    const decoded = decodeURIComponent(loc.slice(site.length));
    return base === '/' ? decoded : decoded.slice(base.length - 1);
  });
}

/** Assert heading structure: exactly one h1, starts at h1, never skips a level. */
export function headingProblems(html) {
  const levels = headingLevels(html);
  const problems = [];
  if (levels.length === 0) return ['no headings at all'];
  if (levels[0] !== 1) problems.push(`first heading is h${levels[0]}, not h1`);
  const h1Count = levels.filter((l) => l === 1).length;
  if (h1Count !== 1) problems.push(`${h1Count} h1 headings`);
  for (let i = 1; i < levels.length; i += 1) {
    if (levels[i] > levels[i - 1] + 1) problems.push(`heading jump h${levels[i - 1]} → h${levels[i]}`);
  }
  return problems;
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
