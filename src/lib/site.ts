import { getCollection } from 'astro:content';
import { absoluteUrl, normalizeBase, withBase as withBaseRaw } from './base.mjs';

/** Normalised base path, e.g. '/' or '/test-repo/'. */
export const BASE: string = normalizeBase(import.meta.env.BASE_URL || '/');

/** Site origin (no trailing slash), e.g. 'https://owner.github.io'. */
export const SITE: string = String(import.meta.env.SITE || 'https://example.github.io').replace(/\/+$/, '');

/** Prefix an internal path with the base path (idempotent, leaves external URLs alone). */
export function withBase(path: string): string {
  return withBaseRaw(path, BASE);
}

/** Absolute URL (site + base + path) with percent-encoded segments for canonical/OG tags. */
export function absUrl(path: string): string {
  return absoluteUrl(path, SITE, BASE);
}

/** Resolve an image field value ('/uploads/x.jpg' or external URL) to a usable src. */
export function imageSrc(value?: string | null): string | null {
  const v = (value ?? '').trim();
  if (!v) return null;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(v)) return v;
  return withBase(v.startsWith('/') ? v : '/' + v);
}

export interface SiteSettings {
  siteTitle: string;
  siteDescription: string;
  footerText: string;
  ogImage?: string;
  accessibilityUrl?: string;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  siteTitle: 'אתר המידע שלנו',
  siteDescription: 'מידע שימושי ומעודכן בעברית',
  footerText: '',
};

export async function getSettings(): Promise<SiteSettings> {
  const entries = await getCollection('settings');
  const data = entries[0]?.data ?? {};
  return {
    siteTitle: data.siteTitle || DEFAULT_SETTINGS.siteTitle,
    siteDescription: data.siteDescription || DEFAULT_SETTINGS.siteDescription,
    footerText: data.footerText || '',
    ogImage: data.ogImage || undefined,
    accessibilityUrl: data.accessibilityUrl || undefined,
  };
}

/** Strip the base path from a URL pathname and decode it, giving the decoded route ('/אודות/'). */
export function routeFromPathname(pathname: string): string {
  let path = pathname || '/';
  if (BASE !== '/') {
    if (path === BASE.slice(0, -1)) path = '/';
    else if (path.startsWith(BASE)) path = '/' + path.slice(BASE.length);
  }
  try {
    path = decodeURIComponent(path);
  } catch {
    /* keep raw path when percent-encoding is invalid */
  }
  if (!path.startsWith('/')) path = '/' + path;
  if (!path.endsWith('/')) path += '/';
  return path.replace(/\/{2,}/g, '/');
}
