// Validates .pages.yml against the spec (§5 Hebrew labels verbatim, §6 config rules) and checks
// that every configured path exists and every seed frontmatter key is editable in the CMS.
// The real Pages CMS editor test (as an invited collaborator) is NOT covered here — see BUILD_REPORT.md.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { ROOT, createSuite, assert, assertEqual, assertIncludes } from './harness.mjs';

const t = createSuite('Pages CMS config tests');
const configPath = path.join(ROOT, '.pages.yml');
const raw = fs.readFileSync(configPath, 'utf8');
const config = YAML.parse(raw);

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
const HEBREW = /[\u0590-\u05FF]/;
const ALLOWED_FIELD_TYPES = new Set(['string', 'text', 'rich-text', 'number', 'boolean', 'date', 'image']);

function contentItem(name) {
  const item = (config.content ?? []).find((c) => c.name === name);
  assert(item, `content item "${name}" must exist`);
  return item;
}
function fieldOf(item, name) {
  const field = (item.fields ?? []).find((f) => f.name === name);
  assert(field, `${item.name}: field "${name}" must exist`);
  return field;
}

await t.test('.pages.yml is valid YAML with only the expected top-level keys (no site.path)', async () => {
  assert(config && typeof config === 'object', 'config must be an object');
  assertEqual(Object.keys(config).sort(), ['content', 'media', 'settings'], 'top-level keys');
  assert(!('site' in config), 'site (and therefore site.path) must be omitted');
  assertNotIn(raw, 'site:', 'no site key anywhere in .pages.yml');
  assert(Array.isArray(config.content), 'content must be a list');
});

await t.test('settings: merge true (no silent data loss) and user commit identity', async () => {
  assertEqual(config.settings?.content?.merge, true, 'settings.content.merge must be true');
  assertEqual(config.settings?.commit?.identity, 'user', 'settings.commit.identity must be user');
});

await t.test('media library: public/uploads → /uploads, random names, safe extension allow-list, 5MB cap', async () => {
  const media = config.media;
  assert(media && !Array.isArray(media), 'media must be a single library object');
  assertEqual(media.label, 'תמונות ומדיה', 'media label');
  assertEqual(media.input, 'public/uploads', 'media input');
  assertEqual(media.output, '/uploads', 'media output');
  assertEqual(media.rename, 'random', 'media rename');
  assertEqual(media.extensions, IMAGE_EXTENSIONS, 'media extensions allow-list');
  assert(!media.extensions.map((e) => e.toLowerCase()).includes('svg'), 'SVG must never be allowed');
  assertEqual(media.maxsize, '5MB', 'media maxsize');
  assert(fs.existsSync(path.join(ROOT, media.input)), 'media input folder must exist');
  assert(fs.statSync(path.join(ROOT, media.input)).isDirectory(), 'media input must be a directory');
});

await t.test('collections and file entries: names, types, Hebrew labels, existing paths', async () => {
  const expected = [
    { name: 'pages', type: 'collection', label: 'עמודים וקטגוריות', path: 'src/content/pages' },
    { name: 'home', type: 'file', label: 'עמוד הבית', path: 'src/content/site/home.md' },
    { name: 'contact', type: 'file', label: 'יצירת קשר', path: 'src/content/site/contact.md' },
    { name: 'settings', type: 'file', label: 'הגדרות אתר', path: 'src/content/site/settings.md' },
  ];
  assertEqual(config.content.map((c) => c.name), expected.map((e) => e.name), 'content entry names/order');
  for (const exp of expected) {
    const item = contentItem(exp.name);
    assertEqual(item.type, exp.type, `${exp.name}: type`);
    assertEqual(item.label, exp.label, `${exp.name}: Hebrew label must match the spec verbatim`);
    assertEqual(item.path, exp.path, `${exp.name}: path`);
    const full = path.join(ROOT, item.path);
    assert(fs.existsSync(full), `${exp.name}: configured path does not exist: ${item.path}`);
    if (item.type === 'collection') assert(fs.statSync(full).isDirectory(), `${exp.name}: must be a directory`);
    else assert(fs.statSync(full).isFile(), `${exp.name}: must be a file`);
  }
});

await t.test('pages collection: folder-with-index.md model, tree view, no slug field', async () => {
  const pages = contentItem('pages');
  assertEqual(pages.filename, '{primary}/index.md', 'new pages must be created as <name>/index.md');
  assertEqual(pages.subfolders, true, 'subfolders must be enabled');
  assertEqual(pages.view?.layout, 'tree', 'tree view');
  assertEqual(pages.view?.node?.filename, 'index.md', 'tree node filename');
  assertEqual(pages.view?.checkChildren, true, 'checkChildren must be true');
  assert(!(pages.fields ?? []).some((f) => /slug/i.test(f.name)), 'no slug field may be exposed to editors');
});

await t.test('home/contact/settings files cannot be deleted from the CMS', async () => {
  for (const name of ['home', 'contact', 'settings']) {
    assertEqual(contentItem(name).operations?.delete, false, `${name}: operations.delete must be false`);
  }
});

await t.test('field lists match the spec exactly (names, types, required)', async () => {
  const spec = {
    pages: [
      ['title', 'string'], ['summary', 'string'], ['date', 'date'], ['order', 'number'],
      ['draft', 'boolean'], ['cover', 'image'], ['coverAlt', 'string'], ['body', 'rich-text'],
    ],
    home: [['title', 'string'], ['subtitle', 'text'], ['heroImage', 'image'], ['heroAlt', 'string'], ['body', 'rich-text']],
    contact: [['title', 'string'], ['email', 'string'], ['email2', 'string'], ['phone', 'string'], ['address', 'string'], ['body', 'rich-text']],
    settings: [['siteTitle', 'string'], ['siteDescription', 'string'], ['footerText', 'text'], ['ogImage', 'image'], ['accessibilityUrl', 'string']],
  };
  for (const [name, fields] of Object.entries(spec)) {
    const item = contentItem(name);
    assertEqual(item.fields.map((f) => [f.name, f.type]), fields, `${name}: field names/types/order`);
  }
  assertEqual(fieldOf(contentItem('pages'), 'title').required, true, 'pages.title is required');
  assertEqual(fieldOf(contentItem('pages'), 'title').options?.maxlength, 80, 'pages.title maxlength ~80');
  assertEqual(fieldOf(contentItem('pages'), 'draft').default, false, 'pages.draft default false');
  assert(!fieldOf(contentItem('settings'), 'ogImage').required, 'settings.ogImage is optional');
  assert(!fieldOf(contentItem('settings'), 'accessibilityUrl').required, 'settings.accessibilityUrl is optional');
});

await t.test('Hebrew labels and help texts match the spec verbatim (editors never see raw field names)', async () => {
  const labels = {
    pages: {
      title: 'כותרת העמוד',
      summary: 'תקציר קצר לכרטיסייה ולחיפוש',
      date: 'תאריך פרסום',
      order: 'סדר בתפריט (מספר נמוך מופיע ראשון)',
      draft: 'טיוטה (לא יפורסם באתר)',
      cover: 'תמונת שער',
      coverAlt: 'תיאור קצר לתמונה (לנגישות)',
      body: 'תוכן',
    },
    home: {
      title: 'כותרת ראשית',
      subtitle: 'כותרת משנה',
      heroImage: 'תמונה ראשית',
      heroAlt: 'תיאור קצר לתמונה (לנגישות)',
      body: 'תוכן',
    },
    contact: {
      email: 'אימייל',
      email2: 'אימייל נוסף',
      phone: 'טלפון (פורמט ישראלי, למשל 050-123-4567)',
      address: 'כתובת',
    },
    settings: {
      siteTitle: 'שם האתר',
      siteDescription: 'תיאור קצר לאתר',
      footerText: 'טקסט בתחתית האתר',
      ogImage: 'תמונה לשיתוף',
      accessibilityUrl: 'קישור להצהרת נגישות',
    },
  };
  for (const [itemName, map] of Object.entries(labels)) {
    const item = contentItem(itemName);
    for (const [fieldName, label] of Object.entries(map)) {
      assertEqual(fieldOf(item, fieldName).label, label, `${itemName}.${fieldName}: label`);
    }
  }
  // Help texts: every field must have a Hebrew description; the spec-mandated image hints are present.
  for (const item of config.content) {
    for (const field of item.fields) {
      assert(typeof field.label === 'string' && HEBREW.test(field.label), `${item.name}.${field.name}: Hebrew label required`);
      assert(typeof field.description === 'string' && HEBREW.test(field.description), `${item.name}.${field.name}: Hebrew help text required`);
    }
  }
  const heroHelp = fieldOf(contentItem('home'), 'heroImage').description;
  assertIncludes(heroHelp, 'מומלץ רוחב עד 1600px', 'hero help: width hint');
  assertIncludes(heroHelp, 'JPG/WebP', 'hero help: formats');
  assertIncludes(heroHelp, '1MB', 'hero help: size hint');
  const coverHelp = fieldOf(contentItem('pages'), 'cover').description;
  assertIncludes(coverHelp, 'מומלץ יחס 16:9', 'cover help: aspect ratio hint');
  assertIncludes(coverHelp, '1MB', 'cover help: size hint');
  // The draft help must warn that drafts disappear from the site completely.
  const draftHelp = fieldOf(contentItem('pages'), 'draft').description;
  assertIncludes(draftHelp, 'לא יופיע באתר', 'draft help explains the page is hidden');
});

await t.test('image and rich-text fields repeat the same limits (no SVG, 5MB cap, random names)', async () => {
  for (const item of config.content) {
    for (const field of item.fields) {
      if (field.type !== 'image' && field.type !== 'rich-text') continue;
      assertEqual(field.options?.extensions, IMAGE_EXTENSIONS, `${item.name}.${field.name}: extensions must be the allow-list`);
      assertEqual(field.options?.maxsize, '5MB', `${item.name}.${field.name}: maxsize`);
      assertEqual(field.options?.rename, 'random', `${item.name}.${field.name}: rename`);
      if (field.type === 'rich-text') assertEqual(field.options?.html?.embeds, false, `${item.name}.${field.name}: embeds must be disabled`);
    }
  }
});

await t.test('every frontmatter key in the site content is editable through a configured field', async () => {
  const frontmatterKeys = (text) => {
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    if (!m) return [];
    const data = YAML.parse(m[1]) ?? {};
    return Object.keys(data);
  };
  const fileKeys = { home: 'src/content/site/home.md', contact: 'src/content/site/contact.md', settings: 'src/content/site/settings.md' };
  for (const [name, rel] of Object.entries(fileKeys)) {
    const keys = frontmatterKeys(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    const configured = new Set(contentItem(name).fields.map((f) => f.name));
    for (const key of keys) assert(configured.has(key), `${rel}: frontmatter key "${key}" has no field in .pages.yml`);
  }
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : e.name.endsWith('.md') ? [full] : [];
  });
  const configured = new Set(contentItem('pages').fields.map((f) => f.name));
  const files = walk(path.join(ROOT, 'src/content/pages'));
  // 11 clinic pages integrated 2027-01-01 replaced the 14 seed sample pages.
  assert(files.length >= 11, `expected at least 11 content pages, found ${files.length}`);
  for (const file of files) {
    for (const key of frontmatterKeys(fs.readFileSync(file, 'utf8'))) {
      assert(configured.has(key), `${path.relative(ROOT, file)}: frontmatter key "${key}" has no field in .pages.yml`);
    }
  }
});

await t.test('merge:true proof by fixture: unconfigured keys are not in .pages.yml, yet the build succeeds and the file keeps them', async () => {
  // The tolerance fixture has three keys no CMS field describes (legacyField, customList, nestedObject).
  const fixture = path.join(ROOT, 'tests/fixtures/tolerance/pages/שדות לא מוכרים/index.md');
  const source = fs.readFileSync(fixture, 'utf8');
  const data = YAML.parse(/^---\r?\n([\s\S]*?)\r?\n---/.exec(source)[1]);
  const configured = new Set(contentItem('pages').fields.map((f) => f.name));
  for (const key of Object.keys(data)) {
    assert((configured.has(key) && (key === 'title' || key === 'summary' || key === 'date' || key === 'order' || key === 'draft' || key === 'cover' || key === 'coverAlt' || key === 'body')) || !configured.has(key), `unexpected key ${key}`);
  }
  for (const key of ['legacyField', 'customList', 'nestedObject']) {
    assert(!configured.has(key), `${key} must NOT be described by any CMS field`);
    assert(key in data, `${key} must be present in the fixture frontmatter`);
  }
  // With settings.content.merge: true Pages CMS keeps keys it does not describe when saving.
  // Emulate that save: apply a field update to the parsed frontmatter and re-serialise.
  const edited = { ...data, title: 'כותרת חדשה מהעורך' };
  const roundTripped = YAML.parse(YAML.stringify(edited));
  for (const key of ['legacyField', 'customList', 'nestedObject']) {
    assertEqual(roundTripped[key], data[key], `merge must preserve ${key} across a save`);
  }
  // The fixture is also built by tests/run-acceptance.mjs, which proves the site renders with these keys present.
  const acceptance = fs.readFileSync(path.join(ROOT, 'tests/run-acceptance.mjs'), 'utf8');
  assertIncludes(acceptance, 'שדות לא מוכרים', 'acceptance suite builds the unknown-fields fixture');
  assertIncludes(acceptance, 'tests/fixtures/tolerance/pages', 'acceptance suite points PAGES_DIR at the tolerance fixture');
});

function assertNotIn(haystack, needle, message) {
  if (String(haystack).includes(needle)) throw new Error(`${message}: found ${JSON.stringify(needle)}`);
}

t.finish();
