import { getCollection, type CollectionEntry } from 'astro:content';
import { routeFromSegments } from './routes.mjs';

export type PageEntry = CollectionEntry<'pages'>;

export interface TreeNode {
  /** Route key without slashes, e.g. "אודות/צוות". */
  key: string;
  /** Decoded URL segments. */
  segments: string[];
  /** Decoded route with trailing slash, e.g. "/אודות/צוות/". */
  route: string;
  /** Hebrew label: page title, or the folder name when the folder has no index.md. */
  label: string;
  /** The page entry (index.md or bare <name>.md), if this node has one. */
  page?: PageEntry;
  order?: number;
  date?: Date;
  summary?: string;
  cover?: string;
  coverAlt?: string;
  children: TreeNode[];
  depth: number;
  /** True when the folder has no index.md — the page is generated with a child list. */
  isFolderOnly: boolean;
}

export interface TreeResult {
  roots: TreeNode[];
  /** Every node (including folder-only nodes) in sorted depth-first order. */
  flat: TreeNode[];
  byKey: Map<string, TreeNode>;
}

/** Sorting: items with `order` first (ascending), then Hebrew localeCompare by label. */
export function compareNodes(a: TreeNode, b: TreeNode): number {
  const ao = a.order;
  const bo = b.order;
  if (ao != null && bo != null) {
    if (ao !== bo) return ao - bo;
  } else if (ao != null) {
    return -1;
  } else if (bo != null) {
    return 1;
  }
  const byLabel = a.label.localeCompare(b.label, 'he');
  if (byLabel !== 0) return byLabel;
  return a.key.localeCompare(b.key, 'he');
}

/** Only entries whose draft flag is exactly `false` are published (draft fails closed). */
export function isPublished(entry: PageEntry): boolean {
  return entry.data.draft === false;
}

export async function getPublishedPages(): Promise<PageEntry[]> {
  return (await getCollection('pages')).filter(isPublished);
}

/**
 * Build the page tree from published entries.
 * - Every page is a node; a page with children is a category.
 * - A folder without index.md still appears (folder-only node) with its children.
 * - Empty folders never appear (no entry would reference them).
 */
export function buildTree(entries: PageEntry[]): TreeResult {
  const byKey = new Map<string, TreeNode>();
  const warned = new Set<string>();

  const ensureNode = (segments: string[]): TreeNode => {
    const key = segments.join('/');
    let node = byKey.get(key);
    if (!node) {
      node = {
        key,
        segments,
        route: routeFromSegments(segments),
        label: segments[segments.length - 1] ?? '',
        children: [],
        depth: segments.length,
        isFolderOnly: true,
      };
      byKey.set(key, node);
    }
    return node;
  };

  for (const entry of entries) {
    const segments = entry.id.split('/').filter(Boolean);
    if (segments.length === 0) continue;
    for (let i = 1; i <= segments.length; i += 1) {
      const node = ensureNode(segments.slice(0, i));
      if (i === segments.length) {
        const title = (entry.data.title ?? '').trim();
        if (!title && !warned.has(entry.id)) {
          warned.add(entry.id);
          const fallback = segments[segments.length - 1];
          console.warn(`[content] לעמוד "${entry.id}" חסרה כותרת (title) — משתמשים בשם התיקייה/הקובץ: "${fallback}". (missing title, falling back to folder/file name)`);
        }
        node.page = entry;
        node.label = title || segments[segments.length - 1];
        node.order = entry.data.order;
        node.date = entry.data.date;
        node.summary = entry.data.summary;
        node.cover = entry.data.cover;
        node.coverAlt = entry.data.coverAlt;
        node.isFolderOnly = false;
      }
    }
  }

  const roots: TreeNode[] = [];
  for (const node of byKey.values()) {
    if (node.segments.length === 1) {
      roots.push(node);
    } else {
      const parent = byKey.get(node.segments.slice(0, -1).join('/'));
      if (parent) parent.children.push(node);
    }
  }

  const sortRecursive = (nodes: TreeNode[]) => {
    nodes.sort(compareNodes);
    for (const node of nodes) sortRecursive(node.children);
  };
  sortRecursive(roots);

  const flat: TreeNode[] = [];
  const collect = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      flat.push(node);
      collect(node.children);
    }
  };
  collect(roots);

  return { roots, flat, byKey };
}

export async function getTree(): Promise<TreeResult> {
  return buildTree(await getPublishedPages());
}

/** Newest first, published pages that have a date. */
export function getRecentPages(tree: TreeResult, limit = 6): TreeNode[] {
  return tree.flat
    .filter((node) => node.page && node.date instanceof Date)
    .sort((a, b) => {
      const diff = (b.date as Date).getTime() - (a.date as Date).getTime();
      if (diff !== 0) return diff;
      const byLabel = a.label.localeCompare(b.label, 'he');
      return byLabel !== 0 ? byLabel : a.key.localeCompare(b.key, 'he');
    })
    .slice(0, limit);
}

export interface Crumb {
  label: string;
  /** Decoded route; omitted for the current page. */
  href?: string;
}

/** Breadcrumbs for a route key: ancestors (linked) followed by the current node (unlinked). */
export function getCrumbs(tree: TreeResult, key: string): Crumb[] {
  const node = tree.byKey.get(key);
  if (!node) return [];
  const crumbs: Crumb[] = [];
  for (let i = 1; i < node.segments.length; i += 1) {
    const ancestor = tree.byKey.get(node.segments.slice(0, i).join('/'));
    if (ancestor) crumbs.push({ label: ancestor.label, href: ancestor.route });
  }
  crumbs.push({ label: node.label });
  return crumbs;
}

/** True when node is the active page or one of its ancestors. */
export function containsRoute(node: TreeNode, currentRoute: string): boolean {
  return currentRoute === node.route || currentRoute.startsWith(node.route);
}
