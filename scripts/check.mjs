// Fails when core or a feature is not isolated or its manifest is wrong. Runs before every build; also: npm run check
import { access, readFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { dirOf, imports, manifests, tables, walk } from './project.mjs';

const problems = [];
const report = (file, message) => problems.push(`${file}: ${message}`);
const exists = path => access(path).then(() => true, () => false);

const FIELDS = {
  manifest: ['id', 'enabled', 'requires', 'pages', 'api', 'slots', 'replaces', 'retired'],
  pages: ['path', 'label', 'area', 'component', 'loader', 'nav', 'icon', 'indexable', 'role'],
  api: ['path', 'handler'],
  slots: ['name', 'component', 'order'],
};
const NEEDED = { pages: ['path', 'label', 'area', 'component'], api: ['path', 'handler'], slots: ['name', 'component'] };

const found = await manifests();
// Spots that pages offer: <Slot name="..."> anywhere in the code.
const offered = new Set();
for (const file of [...(await walk('app', /\.tsx$/)), ...(await walk('core', /\.tsx$/)), ...(await walk('features', /\.tsx$/))]) {
  for (const m of (await readFile(file, 'utf8')).matchAll(/<Slot\s+name=["']([^"']+)["']/g)) offered.add(m[1]);
}

for (const [id, manifest] of found) {
  const file = `${dirOf(id)}/manifest.json`;
  if (!manifest) { report(file, 'missing'); continue; }
  const unknown = (object, kind) => Object.keys(object).filter(k => !FIELDS[kind].includes(k))
    .forEach(k => report(file, `unknown field "${k}". Fix the spelling, or add support for it in scripts/`));
  unknown(manifest, 'manifest');
  if (id === 'core' && (manifest.enabled === false || manifest.requires?.length || manifest.replaces || manifest.retired)) {
    report(file, 'core is always on: keep "enabled": true and "requires": [], with no "replaces" or "retired"');
  }
  if (manifest.id !== id) report(file, `"id" must be "${id}"`);
  if (!Array.isArray(manifest.requires)) { report(file, '"requires" must be a list'); continue; }
  for (const need of manifest.requires) if (!found.has(need)) report(file, `requires "${need}", which does not exist`);
  if (manifest.replaces && !found.has(manifest.replaces)) report(file, `replaces "${manifest.replaces}", which does not exist`);
  for (const kind of ['pages', 'api', 'slots']) {
    for (const item of manifest[kind] ?? []) {
      unknown(item, kind);
      for (const key of NEEDED[kind]) if (!item[key]) report(file, `a ${kind} entry needs "${key}"`);
    }
  }
  const need = async path => { if (!(await exists(join(dirOf(id), path)))) report(file, `names ${path}, which does not exist`); };
  for (const page of manifest.pages ?? []) {
    if (!['public', 'app'].includes(page.area)) report(file, `"area" must be "public" or "app"`);
    if (page.component) await need(`frontend/pages/${page.component}.tsx`);
    if (page.loader) await need(`backend/loaders/${page.loader}.ts`);
    if (page.icon) {
      await need(page.icon);
      const svg = await readFile(join(dirOf(id), page.icon), 'utf8').catch(() => '');
      if (svg && (!svg.trim().startsWith('<svg') || /<script|\son\w+=|javascript:/i.test(svg))) {
        report(file, `${page.icon} must be a plain SVG: no scripts or event handlers`);
      }
    }
  }
  for (const api of manifest.api ?? []) if (api.handler) await need(`backend/api/${api.handler}.ts`);
  for (const slot of manifest.slots ?? []) {
    if (slot.component) await need(`frontend/components/${slot.component}.tsx`);
    if (slot.name && !offered.has(slot.name)) report(file, `no page offers the spot "${slot.name}" (<Slot name="${slot.name}">)`);
    if (slot.name === 'site.head') {
      const code = await readFile(join(dirOf(id), `frontend/components/${slot.component}.tsx`), 'utf8').catch(() => '');
      if (/<title|rel=["']canonical|name=["']description/.test(code)) {
        report(file, 'site.head must not set title, description or canonical; each page does that');
      }
    }
  }
}
const reaches = (from, to, seen = new Set()) => (found.get(from)?.requires ?? [])
  .some(n => n === to || (!seen.has(n) && seen.add(n) && reaches(n, to, seen)));
for (const id of found.keys()) if (reaches(id, id)) report(`${dirOf(id)}/manifest.json`, 'circular dependency');

// Imports.
for (const file of [...(await walk('features', /\.(ts|tsx)$/)), ...(await walk('core', /\.(ts|tsx)$/))]) {
  const [top, me] = file.split(sep);
  for (const target of await imports(file)) {
    const [area, other, side, ...rest] = target.split(sep);
    if (top === 'core') {
      // Core may render slots (generated/slots); it never imports a feature by name.
      if (['app', 'features'].includes(area) || (area === 'generated' && other !== 'slots')) report(file, `core must not import from ${area}/`);
      continue;
    }
    if (area === 'app') report(file, 'features must not import from app/');
    if (area !== 'features' || other === me) continue;
    const entry = ['backend', 'frontend'].includes(side) && (rest.length === 0 || /^index(\.ts)?$/.test(rest.join('/')));
    if (!entry) report(file, `import "${other}" only through its backend or frontend index.ts`);
    if (!found.get(me)?.requires.includes(other)) report(file, `add "${other}" to "requires" in features/${me}/manifest.json`);
  }
}

// Browser code never imports server code (types are fine).
for (const file of [...(await walk('features', /\.(ts|tsx)$/)), ...(await walk('core', /\.(ts|tsx)$/))]) {
  if (!file.split(sep).includes('frontend')) continue;
  const text = (await readFile(file, 'utf8')).replace(/^\s*(import|export)\s+type\s[^;]*;/gm, '');
  if (/(from|import)\s*\(?\s*['"][^'"]*(\/backend(\/|['"])|generated\/server|['"]pg['"])/.test(text)) {
    report(file, 'frontend code must not import backend code; load data with a loader or an API route');
  }
}

// app/ may borrow from a feature (home page, hooks) only if that disappears when the feature is off.
for (const file of await walk('app', /\.(ts|tsx)$/)) {
  const text = await readFile(file, 'utf8');
  for (const id of new Set((await imports(file)).map(t => t.split(sep)).filter(t => t[0] === 'features').map(t => t[1]))) {
    if (!new RegExp(`isEnabled\\(['"]${id}['"]\\)`).test(text)) report(file, `wrap what you use from "${id}" in isEnabled('${id}')`);
  }
}

// A module's tables are used only by that module (and by versions that replace it).
const owner = await tables(found.keys());
for (const file of [...(await walk('features', /\.(ts|sql)$/)), ...(await walk('core', /\.(ts|sql)$/))]) {
  const [top, folder] = file.split(sep);
  const me = top === 'core' ? 'core' : folder;
  const text = await readFile(file, 'utf8');
  const family = new Set([me]);
  for (let old = found.get(me)?.replaces; old && !family.has(old); old = found.get(old)?.replaces) family.add(old);
  for (const [table, id] of owner) {
    if (family.has(id)) continue;
    if (new RegExp(`\\b(from|join|into|update)\\s+"?${table}\\b`, 'i').test(text)) {
      report(file, `uses table "${table}" of "${id}"; call a function from ${dirOf(id)}/backend instead`);
    }
    if (new RegExp(`\\breferences\\s+"?${table}\\b`, 'i').test(text) && id !== 'core' && !found.get(me)?.requires.includes(id)) {
      report(file, `references "${table}" but "${id}" is not in "requires"`);
    }
  }
}

if (problems.length) {
  console.error(`Feature rules broken:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Features OK (${found.size}).`);
