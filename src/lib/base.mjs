// Base-path helpers shared by Astro config, templates, Markdown plugins and Node scripts.
// Everything is idempotent so withBase(withBase(x)) === withBase(x).

/** @param {unknown} input @returns {string} base path with leading and trailing slash, or '/' */
export function normalizeBase(input) {
  let b = input == null ? '' : String(input).trim();
  if (b === '' || b === '/') return '/';
  if (/^https?:\/\//i.test(b)) {
    try {
      b = new URL(b).pathname;
    } catch {
      return '/';
    }
  }
  if (!b.startsWith('/')) b = '/' + b;
  if (!b.endsWith('/')) b += '/';
  return b.replace(/\/{2,}/g, '/');
}

/** True for absolute URLs, protocol-relative URLs, and non-http schemes. */
export function isExternalOrSpecial(value) {
  return /^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//') || value.startsWith('#');
}

/**
 * Prefix a root-relative (or bare) path with the site base path.
 * Absolute URLs, protocol-relative URLs, fragments, mailto:/tel: are returned untouched.
 * Already-prefixed paths are returned untouched (idempotent).
 * @param {string | null | undefined} path
 * @param {string} [base]
 */
export function withBase(path, base = '/') {
  const b = normalizeBase(base);
  const p = path == null ? '' : String(path).trim();
  if (p === '') return b;
  if (isExternalOrSpecial(p)) return p;
  if (b === '/') return p.startsWith('/') ? p : '/' + p;
  if (p === b.slice(0, -1) || p.startsWith(b)) return p;
  return b + (p.startsWith('/') ? p.slice(1) : p);
}

/** Percent-encode each path segment (keeps '/'). Hebrew paths become valid URLs when shared. */
export function encodePath(path) {
  return String(path)
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/** Build an absolute URL from site origin + base + path. */
export function absoluteUrl(path, site, base = '/') {
  const origin = String(site || 'https://example.github.io').replace(/\/+$/, '');
  const full = withBase(path, base);
  if (/^https?:\/\//i.test(full)) return full;
  return origin + encodePath(full);
}
