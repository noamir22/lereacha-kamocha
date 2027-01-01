// Astro configuration. Origin and base come from env vars supplied by GitHub Actions
// (actions/configure-pages outputs SITE_URL and BASE_PATH) with safe local defaults.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { unified } from '@astrojs/markdown-remark';
import { normalizeBase } from './src/lib/base.mjs';
import { buildRehypePlugins } from './src/lib/markdown.mjs';
import { routeGuard } from './src/integrations/route-guard.mjs';

const base = normalizeBase(process.env.BASE_PATH || '/');
const site = String(process.env.SITE_URL || 'https://example.github.io').replace(/\/+$/, '');

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  integrations: [routeGuard(), sitemap()],
  markdown: {
    // Astro 7 defaults to Sätteri, which does not run rehype plugins. unified() from
    // @astrojs/markdown-remark runs the sanitise + base-prefix pipeline for every Markdown file.
    processor: unified({
      rehypePlugins: buildRehypePlugins({ base }),
    }),
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
