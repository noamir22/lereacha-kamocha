// One Markdown pipeline (unified / rehype, used through Astro's `unified()` processor):
//   1. drops dangerous raw HTML elements together with their content (<script>, <iframe>, ...)
//   2. sanitises the remaining HTML (allow-list tags/attributes, no event handlers, no javascript:/data: URLs)
//   3. prefixes root-relative image/link URLs with the site base path (idempotent)
//   4. adds rel="noopener noreferrer" to external links
import { visit } from 'unist-util-visit';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { withBase } from './base.mjs';

const DANGEROUS_ELEMENTS = new Set([
  'script',
  'style',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'form',
  'input',
  'button',
  'select',
  'option',
  'textarea',
  'template',
  'svg',
  'math',
  'noscript',
  'link',
  'meta',
  'base',
  'audio',
  'video',
  'canvas',
]);

/** Rehype plugin: remove dangerous elements entirely (including their text children). */
export function rehypeDropDangerous() {
  return (tree) => {
    visit(tree, 'element', (node, index, parent) => {
      if (parent && typeof index === 'number' && DANGEROUS_ELEMENTS.has(node.tagName)) {
        parent.children.splice(index, 1);
        return index; // re-visit the node now at this index
      }
      return undefined;
    });
  };
}

// Allow-list schema: GitHub's default schema, tightened (no form controls, no iframes/media)
// and extended with the handful of tags/attributes our Markdown needs.
const baseAttributes = defaultSchema.attributes ?? {};
const baseTags = defaultSchema.tagNames ?? [];
export const sanitizeSchema = {
  ...defaultSchema,
  // `bdi` (with its `dir` attribute, allowed globally below) is required by spec §7 for LTR
  // isolation of phone numbers, emails, URLs and mixed tokens inside Hebrew RTL text.
  tagNames: [...new Set([...baseTags.filter((t) => t !== 'input'), 'figure', 'figcaption', 'mark', 'bdi'])],
  attributes: {
    ...baseAttributes,
    a: ['href', 'title', 'ariaLabel', 'ariaDescribedBy', 'ariaLabelledBy', 'dataFootnoteBackref', 'dataFootnoteRef', ['className', 'data-footnote-backref']],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading', 'decoding'],
    th: ['align', 'colSpan', 'rowSpan', 'scope'],
    td: ['align', 'colSpan', 'rowSpan'],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto', 'tel'],
    src: ['http', 'https'],
    cite: ['http', 'https'],
  },
  strip: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'template', 'svg', 'math'],
};

/**
 * Rehype plugin: prefix root-relative href/src with the base path.
 * Skips protocol-relative `//`, absolute URLs, fragments, and URLs that already carry the base.
 * @param {{ base?: string }} [options]
 */
export function rehypeBaseUrls(options = {}) {
  const base = options.base ?? '/';
  return (tree) => {
    visit(tree, 'element', (node) => {
      const props = node.properties ?? (node.properties = {});
      for (const attr of ['href', 'src']) {
        const value = props[attr];
        if (typeof value !== 'string') continue;
        if (!value.startsWith('/') || value.startsWith('//')) continue;
        props[attr] = withBase(value, base);
      }
      if (node.tagName === 'img') {
        if (props.loading == null) props.loading = 'lazy';
        if (props.decoding == null) props.decoding = 'async';
      }
    });
  };
}

/**
 * Rehype plugin: the page template renders the one and only <h1>, so a `# heading`
 * written in the body becomes an <h2>. Heading ids are generated later by Astro.
 */
export function rehypeDemoteH1() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName === 'h1') node.tagName = 'h2';
    });
  };
}

/** Rehype plugin: external http(s) links get rel="noopener noreferrer". */
export function rehypeExternalLinks() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'a') return;
      const props = node.properties ?? (node.properties = {});
      const href = typeof props.href === 'string' ? props.href : '';
      if (/^(?:https?:)?\/\//i.test(href)) {
        const existing = typeof props.rel === 'string' ? props.rel.split(/\s+/) : [];
        for (const token of ['noopener', 'noreferrer']) if (!existing.includes(token)) existing.push(token);
        props.rel = existing.join(' ');
      }
    });
  };
}

/**
 * Build the ordered rehype plugin list for the unified Markdown processor.
 * @param {{ base?: string }} [options]
 */
export function buildRehypePlugins(options = {}) {
  const base = options.base ?? '/';
  return [
    // Astro's unified processor parses raw HTML with rehype-raw only AFTER user plugins,
    // so we parse it first ourselves: every raw element then passes through the same
    // drop + sanitise + base-prefix steps as Markdown-generated elements.
    rehypeRaw,
    rehypeDropDangerous,
    [rehypeSanitize, sanitizeSchema],
    rehypeDemoteH1,
    [rehypeBaseUrls, { base }],
    rehypeExternalLinks,
  ];
}
