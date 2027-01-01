// Content Layer API only: src/content.config.ts + glob() loaders + z from astro/zod.
// Every field is tolerant (see src/lib/tolerant.mjs): null/'' -> undefined, optional, .catch(undefined),
// one warning per fallback, draft fails closed.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { failClosedDraft, tolerantDate, tolerantNumber, tolerantString } from './lib/tolerant.mjs';
import { idFromSegments, routeSegmentsFromPath } from './lib/routes.mjs';

const projectRoot = process.cwd();
const pagesDir = path.resolve(projectRoot, process.env.PAGES_DIR || 'src/content/pages');
const pagesBase = pathToFileURL(pagesDir.endsWith(path.sep) ? pagesDir : pagesDir + path.sep);
// SITE_DIR is only overridden by the acceptance fixtures (to prove missing settings/home/contact
// files render fallbacks). Normal builds always read src/content/site.
const siteDir = path.resolve(projectRoot, process.env.SITE_DIR || 'src/content/site');
const siteBase = pathToFileURL(siteDir.endsWith(path.sep) ? siteDir : siteDir + path.sep);

// One glob per fixed file: a missing file yields zero entries instead of crashing the loader,
// so settings/home/contact can fall back gracefully.
const settings = defineCollection({
  loader: glob({ pattern: 'settings.md', base: siteBase }),
  schema: z.object({
    siteTitle: tolerantString('siteTitle'),
    siteDescription: tolerantString('siteDescription'),
    footerText: tolerantString('footerText'),
    ogImage: tolerantString('ogImage'),
    accessibilityUrl: tolerantString('accessibilityUrl'),
  }),
});

const home = defineCollection({
  loader: glob({ pattern: 'home.md', base: siteBase }),
  schema: z.object({
    title: tolerantString('title'),
    subtitle: tolerantString('subtitle'),
    heroImage: tolerantString('heroImage'),
    heroAlt: tolerantString('heroAlt'),
  }),
});

const contact = defineCollection({
  loader: glob({ pattern: 'contact.md', base: siteBase }),
  schema: z.object({
    title: tolerantString('title'),
    email: tolerantString('email'),
    email2: tolerantString('email2'),
    phone: tolerantString('phone'),
    address: tolerantString('address'),
  }),
});

const pages = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: pagesBase,
    // Route/id comes only from the file path, never from the title.
    generateId: ({ entry }) => idFromSegments(routeSegmentsFromPath(entry)),
  }),
  schema: z.object({
    title: tolerantString('title'),
    summary: tolerantString('summary'),
    date: tolerantDate('date'),
    order: tolerantNumber('order'),
    draft: failClosedDraft('draft'),
    cover: tolerantString('cover'),
    coverAlt: tolerantString('coverAlt'),
  }),
});

export const collections = { settings, home, contact, pages };
