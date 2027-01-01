// URL derivation from file names inside the pages collection.
// A page's URL depends ONLY on its folder/file name, never on its title.
import GithubSlugger from 'github-slugger';

/**
 * Slugify one path segment the same way Astro's glob loader does (github-slugger:
 * Hebrew letters are preserved, Latin is lowercased, `"` and `״` are dropped, spaces
 * become hyphens), then tidy repeated/leading/trailing hyphens.
 * @param {string} segment
 */
export function slugifySegment(segment) {
  const trimmed = String(segment ?? '').trim();
  if (trimmed === '') return '';
  const slug = new GithubSlugger().slug(trimmed);
  return slug.replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * Compute decoded URL segments for a Markdown file path relative to the pages root.
 * `foo/index.md` -> ['foo']; `foo/bar.md` -> ['foo', 'bar']; `foo.md` -> ['foo'].
 * @param {string} relativePath posix separators, e.g. 'אודות/צוות/index.md'
 * @returns {string[]}
 */
export function routeSegmentsFromPath(relativePath) {
  const parts = String(relativePath)
    .replace(/\\/g, '/')
    .split('/')
    .filter((part) => part !== '' && part !== '.');
  const file = parts.pop() ?? '';
  const stem = file.replace(/\.md$/i, '');
  const raw = stem.toLowerCase() === 'index' ? parts : [...parts, stem];
  return raw.map(slugifySegment);
}

/** True when the file is a folder node file (`index.md`). */
export function isIndexFile(relativePath) {
  return /(^|\/)index\.md$/i.test(String(relativePath).replace(/\\/g, '/'));
}

/** @param {string[]} segments decoded segments @returns {string} decoded route with trailing slash */
export function routeFromSegments(segments) {
  return segments.length === 0 ? '/' : '/' + segments.join('/') + '/';
}

/** Content-collection id (used by the glob loader's generateId). */
export function idFromSegments(segments) {
  return segments.join('/');
}

/** Human-readable route for breadcrumb labels / fallbacks. */
export function labelFromSegments(segments) {
  return segments.length ? segments[segments.length - 1] : '';
}
