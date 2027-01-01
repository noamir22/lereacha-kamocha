// Pre-build guard: computes every final route from src/content/pages and FAILS the build on
//  - duplicate routes (e.g. צוות.md vs צוות/index.md, Hello World.md vs hello-world.md)
//  - reserved names (contact, 404, uploads, _astro, root '/', real public assets, names starting with _ or .)
//  - names that cannot produce a URL segment (e.g. "!!!.md")
// Runs automatically through the route-guard Astro integration and standalone via `npm run check:content`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { routeSegmentsFromPath } from '../src/lib/routes.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..');

// Built-in site routes and generated files that content pages may never shadow.
const FIXED_RESERVED = [
  { name: 'contact', reason: 'עמוד יצירת הקשר המובנה (built-in contact page)' },
  { name: '404', reason: 'עמוד שגיאה 404 (404 error page)' },
  { name: 'uploads', reason: 'תיקיית המדיה /uploads/ (media folder)' },
  { name: '_astro', reason: 'נכסי build של האתר (built assets folder)' },
  { name: 'sitemap-index.xml', reason: 'מפת האתר (sitemap)' },
  { name: 'sitemap-0.xml', reason: 'מפת האתר (sitemap)' },
  { name: 'favicon.ico', reason: 'נכס סטטי (static asset)' },
  { name: 'favicon.svg', reason: 'נכס סטטי (static asset)' },
  { name: 'robots.txt', reason: 'נכס סטטי (static asset)' },
  { name: 'pagefind', reason: 'חיפוש עתידי (reserved for future search)' },
  { name: '_redirects', reason: 'קובץ הפניות (redirects file)' },
  { name: '_headers', reason: 'קובץ כותרות (headers file)' },
];

/** @param {string} dir @param {string} root @returns {string[]} relative posix paths */
function listMarkdownFiles(dir, root) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && /\.md$/i.test(entry.name)) out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

/** @param {string} pagesDir @param {string} projectRoot */
export function checkContent(options = {}) {
  const projectRoot = path.resolve(options.projectRoot ?? DEFAULT_ROOT);
  const pagesDir = path.resolve(projectRoot, options.pagesDir ?? process.env.PAGES_DIR ?? 'src/content/pages');
  const publicDir = path.resolve(projectRoot, 'public');

  const reserved = new Map(FIXED_RESERVED.map((r) => [r.name, r.reason]));
  if (fs.existsSync(publicDir)) {
    for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
      const name = entry.name.replace(/\/+$/, '');
      if (!reserved.has(name)) {
        reserved.set(name, `קובץ/תיקייה קיימים בתיקיית public (existing public/ asset "${name}")`);
      }
    }
  }

  const errors = [];
  /** @type {Map<string, {route: string, files: string[]}>} */
  const byRoute = new Map();
  /** @type {Map<string, {route: string, file: string, segments: string[]}>} */
  const routes = new Map();
  const files = listMarkdownFiles(pagesDir, projectRoot);
  const displayRoot = path.relative(projectRoot, pagesDir).split(path.sep).join('/') || '.';

  for (const rel of files) {
    const relToPages = path.relative(pagesDir, path.join(projectRoot, rel)).split(path.sep).join('/');
    const segments = routeSegmentsFromPath(relToPages);
    const route = segments.length ? '/' + segments.join('/') + '/' : '/';

    if (segments.some((segment) => segment === '')) {
      errors.push(
        [
          `✖ [invalid-name] לא ניתן להפיק כתובת עמוד מהקובץ "${rel}".`,
          `  כתובת (route): "${route}" — חלק מהשם מתרוקן אחרי ניקוי תווים (רווחים/סימני פיסוק בלבד).`,
          `  English: File "${rel}" cannot produce a URL segment (name is empty after slug cleanup). Rename the file or folder using letters or digits.`,
        ].join('\n'),
      );
      continue;
    }

    if (segments.length === 0) {
      errors.push(
        [
          `✖ [reserved-route] שם שמור (reserved route) — הקובץ "${rel}" מייצר את הכתובת "/" של עמוד הבית.`,
          `  הכתובת "/" שמורה לעמוד הבית (Home is a built-in route). יש להעביר את הקובץ לתיקייה עם שם אחר.`,
          `  English: File "${rel}" maps to the reserved route "/" (home page). Move it into a named folder.`,
        ].join('\n'),
      );
      continue;
    }

    const first = segments[0];
    if (first.startsWith('_') || first.startsWith('.')) {
      errors.push(
        [
          `✖ [reserved-route] שם שמור (reserved route) — הקובץ "${rel}" מייצר את הכתובת "${route}".`,
          `  שמות שמתחילים בקו תחתון או בנקודה (${first}) שמורים למערכת.`,
          `  English: File "${rel}" maps to reserved route "${route}": top-level names starting with "_" or "." are reserved.`,
        ].join('\n'),
      );
      continue;
    }

    if (reserved.has(first)) {
      errors.push(
        [
          `✖ [reserved-route] שם שמור (reserved route) — הקובץ "${rel}" מייצר את הכתובת "${route}".`,
          `  הרכיב הראשון "${first}" שמור: ${reserved.get(first)}.`,
          `  English: File "${rel}" maps to reserved route "${route}" ("${first}" is reserved by the site: ${reserved.get(first)}).`,
          `  פתרון / Fix: יש לבחור שם אחר לתיקייה או לקובץ (choose another folder/file name).`,
        ].join('\n'),
      );
      continue;
    }

    if (!byRoute.has(route)) byRoute.set(route, { route, files: [] });
    byRoute.get(route).files.push(rel);
    routes.set(rel, { route, file: rel, segments });
  }

  for (const { route, files: colliding } of byRoute.values()) {
    if (colliding.length < 2) continue;
    errors.push(
      [
        `✖ [route-collision] התנגשות בכתובת עמוד (route collision) — ${colliding.length} קבצים מייצרים את אותה כתובת "${route}":`,
        ...colliding.map((f) => `    • ${f}`),
        `  בעברית: הקבצים ${colliding.map((f) => `"${f}"`).join(' ו-')} מייצרים כולם את הכתובת "${route}".`,
        `  English: ${colliding.map((f) => `"${f}"`).join(' and ')} all resolve to the same route "${route}". Astro would silently drop one of them.`,
        `  פתרון / Fix: יש להשאיר קובץ אחד ולשנות שם או למחוק את האחר (rename or delete all but one; for a category page keep "<name>/index.md", for a single page keep "<name>.md").`,
      ].join('\n'),
    );
  }

  return { ok: errors.length === 0, errors, files, routes, pagesDir: displayRoot };
}

function main() {
  const result = checkContent();
  if (!result.ok) {
    console.error('\nבדיקת התוכן נכשלה — Build stopped by route guard:\n');
    for (const error of result.errors) console.error(error + '\n');
    process.exit(1);
  }
  console.log(`✓ בדיקת נתיבים עברה: ${result.files.length} קבצי תוכן, אין התנגשויות ואין שמות שמורים. (route check passed)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
