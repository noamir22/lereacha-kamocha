// Post-build crawl of dist/: fails on broken internal links/images, on any root-relative URL that is
// missing the base prefix, on external links without rel="noopener noreferrer", on wrong canonical/og:url
// and on sitemap URLs that do not carry site + base. Runs automatically as npm `postbuild` and in CI.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { normalizeBase } from '../src/lib/base.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..');

const SKIP_SCHEME = /^(?:#|mailto:|tel:|sms:|javascript:|data:|blob:)/i;
const EXTERNAL = /^(?:https?:)?\/\//i;

function decodeEntities(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function parseAttributes(attrText) {
  const attrs = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(attrText))) {
    attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function listFiles(dir, predicate) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && predicate(full)) out.push(full);
    }
  };
  walk(dir);
  return out;
}

const toPosix = (p) => p.split(path.sep).join('/');

export function crawlDist(options = {}) {
  const projectRoot = path.resolve(options.projectRoot ?? DEFAULT_ROOT);
  const distDir = path.resolve(projectRoot, options.distDir ?? process.env.DIST_DIR ?? 'dist');
  const base = normalizeBase(options.base ?? process.env.BASE_PATH ?? '/');
  const site = String(options.site ?? process.env.SITE_URL ?? 'https://example.github.io').replace(/\/+$/, '');
  const expectedPrefix = site + (base === '/' ? '/' : base);

  const violations = [];
  const stats = { htmlFiles: 0, urlsChecked: 0, headUrlsChecked: 0, sitemapUrlsChecked: 0 };
  const addViolation = (file, kind, detail) => violations.push({ file: toPosix(path.relative(distDir, file)), kind, detail });

  if (!fs.existsSync(distDir)) {
    return { ok: false, violations: [{ file: 'dist', kind: 'missing-dist', detail: `dist directory not found: ${distDir}` }], stats };
  }

  /** Strip the configured base from a decoded URL path. Returns null when the path is outside the base. */
  function stripBase(urlPath) {
    if (base === '/') return urlPath.startsWith('/') ? urlPath : null;
    if (urlPath === base.slice(0, -1)) return '/';
    if (urlPath.startsWith(base)) return '/' + urlPath.slice(base.length);
    return null;
  }

  /** Resolve a decoded site path (base already stripped) to a file inside dist, or null. */
  function resolveDistPath(sitePath) {
    if (sitePath == null) return null;
    let p = sitePath;
    if (p.endsWith('/')) p += 'index.html';
    let rel = p.replace(/^\/+/, '');
    const direct = path.resolve(distDir, rel);
    if (!direct.startsWith(path.resolve(distDir) + path.sep) && direct !== path.resolve(distDir)) return null;
    if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;
    if (fs.existsSync(path.join(direct, 'index.html'))) return path.join(direct, 'index.html');
    return null;
  }

  const htmlFiles = listFiles(distDir, (f) => f.toLowerCase().endsWith('.html'));

  for (const file of htmlFiles) {
    stats.htmlFiles += 1;
    const html = fs.readFileSync(file, 'utf8');
    const relFile = toPosix(path.relative(distDir, file));
    // URL of this page as served (with base) — used only to resolve relative URLs.
    const cleanRel = relFile === 'index.html' ? '' : relFile.replace(/(^|\/)index\.html$/, '$1');
    const pageUrl = ('/' + base + cleanRel).replace(/\/{2,}/g, '/');

    // ---- head checks ----
    const canonical = /<link\b[^>]*rel=["']canonical["'][^>]*>/i.exec(html);
    if (canonical && !/\bnoindex\b/i.test(html)) {
      if (!canonical[0].includes('href=')) {
        addViolation(file, 'bad-canonical', 'canonical link has no href');
      } else {
        const attrs = parseAttributes(canonical[0].replace(/^<link\b/i, '').replace(/>$/, ''));
        stats.headUrlsChecked += 1;
        if (!attrs.href || !attrs.href.startsWith(expectedPrefix)) {
          addViolation(file, 'bad-canonical', `canonical "${attrs.href ?? ''}" does not start with "${expectedPrefix}"`);
        } else {
          const decodedCanon = decodeURIComponent(attrs.href.slice(site.length).split(/[?#]/)[0]);
          if (!resolveDistPath(stripBase(decodedCanon))) addViolation(file, 'bad-canonical', `canonical target not found in dist: ${attrs.href}`);
        }
      }
    } else if (!/\bnoindex\b/i.test(html) && !/404/.test(relFile)) {
      addViolation(file, 'missing-canonical', 'page has no <link rel="canonical">');
    }

    for (const m of html.matchAll(/<meta\b([^>]*)>/gi)) {
      const attrs = parseAttributes(m[1]);
      if (attrs.property === 'og:url' || attrs.property === 'og:image') {
        stats.headUrlsChecked += 1;
        if (!attrs.content || !attrs.content.startsWith(expectedPrefix)) {
          addViolation(file, 'bad-og-url', `${attrs.property} "${attrs.content ?? ''}" does not start with "${expectedPrefix}"`);
        } else if (attrs.property === 'og:image') {
          const decoded = decodeURIComponent(attrs.content.slice(site.length).split(/[?#]/)[0]);
          if (!resolveDistPath(stripBase(decoded))) addViolation(file, 'bad-og-image', `og:image target not found in dist: ${attrs.content}`);
        }
      }
    }

    // ---- links / images / scripts ----
    const tagRe = /<([a-zA-Z][\w:-]*)\b([^>]*)>/g;
    let tag;
    while ((tag = tagRe.exec(html))) {
      const tagName = tag[1].toLowerCase();
      if (tagName === 'meta' || tagName === 'link' && /rel=["']canonical["']/i.test(tag[2] ?? '')) continue;
      const attrs = parseAttributes(tag[2] ?? '');

      if (tagName === 'a' && attrs.href && /^https?:\/\//i.test(attrs.href) && !attrs.href.startsWith(site + '/')) {
        const rel = (attrs.rel ?? '').split(/\s+/);
        if (!rel.includes('noopener') || !rel.includes('noreferrer')) {
          addViolation(file, 'external-link-rel', `<a href="${attrs.href}"> is missing rel="noopener noreferrer"`);
        }
      }

      for (const attrName of ['href', 'src']) {
        if (!(attrName in attrs)) continue;
        if (tagName === 'link' && (attrs.rel ?? '').toLowerCase() === 'canonical') continue; // checked above
        const rawValue = (attrs[attrName] ?? '').trim();
        if (rawValue === '' || SKIP_SCHEME.test(rawValue) || EXTERNAL.test(rawValue)) continue;
        stats.urlsChecked += 1;

        let resolvedPath;
        if (rawValue.startsWith('/')) {
          if (base !== '/' && !(rawValue === base.slice(0, -1) || rawValue.startsWith(base))) {
            addViolation(file, 'missing-base', `<${tagName} ${attrName}="${rawValue}"> is root-relative but missing base prefix "${base}"`);
            continue;
          }
          resolvedPath = rawValue;
        } else {
          // Relative URL: resolve against this page's served URL (which already includes base).
          try {
            resolvedPath = new URL(rawValue, 'http://local.invalid' + pageUrl).pathname;
          } catch {
            addViolation(file, 'invalid-url', `<${tagName} ${attrName}="${rawValue}"> cannot be resolved`);
            continue;
          }
        }

        const noHash = resolvedPath.split(/[?#]/)[0];
        let decoded;
        try {
          decoded = decodeURIComponent(noHash);
        } catch {
          addViolation(file, 'invalid-url', `<${tagName} ${attrName}="${rawValue}"> has invalid percent-encoding`);
          continue;
        }
        const sitePath = stripBase(decoded);
        if (sitePath == null) {
          addViolation(file, 'missing-base', `<${tagName} ${attrName}="${rawValue}"> resolves to "${decoded}" which is outside base "${base}"`);
          continue;
        }
        if (!resolveDistPath(sitePath)) {
          addViolation(file, 'broken-link', `<${tagName} ${attrName}="${rawValue}"> → "${decoded}" not found in dist`);
        }
      }
    }
  }

  // Root-relative url(...) in built CSS must carry the base prefix and exist.
  for (const cssFile of listFiles(distDir, (f) => f.toLowerCase().endsWith('.css'))) {
    const css = fs.readFileSync(cssFile, 'utf8');
    const relCss = toPosix(path.relative(distDir, cssFile));
    const cssUrl = ('/' + base + relCss).replace(/\/{2,}/g, '/');
    const urlRe = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/g;
    let m;
    while ((m = urlRe.exec(css))) {
      const value = (m[1] ?? m[2] ?? m[3] ?? '').trim();
      if (value === '' || /^(?:data:|https?:|#|\/\/)/i.test(value)) continue;
      stats.urlsChecked += 1;
      let resolvedPath;
      if (value.startsWith('/')) {
        if (base !== '/' && !value.startsWith(base)) {
          addViolation(cssFile, 'missing-base', `url(${value}) in CSS is root-relative but missing base prefix "${base}"`);
          continue;
        }
        resolvedPath = value;
      } else {
        resolvedPath = new URL(value, 'http://local.invalid' + cssUrl).pathname;
      }
      const decoded = decodeURIComponent(resolvedPath.split(/[?#]/)[0]);
      if (!resolveDistPath(stripBase(decoded))) addViolation(cssFile, 'broken-css-url', `url(${value}) → "${decoded}" not found in dist`);
    }
  }

  // Sitemap: every <loc> must start with site + base.
  const sitemapFiles = listFiles(distDir, (f) => /sitemap.*\.xml$/i.test(path.basename(f)));
  if (!sitemapFiles.some((f) => path.basename(f) === 'sitemap-index.xml')) {
    addViolation(path.join(distDir, 'sitemap-index.xml'), 'missing-sitemap', 'No sitemap-index.xml found in dist');
  }
  for (const sitemap of sitemapFiles) {
    const xml = fs.readFileSync(sitemap, 'utf8');
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    if (path.basename(sitemap) === 'sitemap-index.xml' && locs.length === 0) {
      addViolation(sitemap, 'missing-sitemap', 'sitemap-index.xml has no <loc> entries');
    }
    for (const loc of locs) {
      stats.sitemapUrlsChecked += 1;
      if (!loc.startsWith(expectedPrefix)) addViolation(sitemap, 'bad-sitemap-url', `<loc>${loc}</loc> does not start with "${expectedPrefix}"`);
      if (!resolveDistPath(stripBase(decodeURIComponent(loc.slice(site.length))))) addViolation(sitemap, 'bad-sitemap-url', `<loc>${loc}</loc> does not exist in dist`);
    }
  }

  return { ok: violations.length === 0, violations, stats, base, site };
}

function main() {
  const result = crawlDist();
  if (!result.ok) {
    console.error(`\n✖ crawl-dist failed (base "${result.base}"): ${result.violations.length} problem(s)\n`);
    for (const v of result.violations) console.error(`  [${v.kind}] ${v.file}: ${v.detail}`);
    process.exit(1);
  }
  console.log(
    `✓ crawl-dist passed (base "${result.base}", site "${result.site}"): ${result.stats.htmlFiles} HTML files, ${result.stats.urlsChecked} internal URLs, ${result.stats.headUrlsChecked} canonical/og URLs, ${result.stats.sitemapUrlsChecked} sitemap URLs checked.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
