// Small shared helpers for the scripts.
import { readdir, readFile } from 'node:fs/promises';
import { join, normalize, dirname } from 'node:path';

// Files under a folder.
export async function walk(dir, match = /\.(ts|tsx|mjs|sql)$/) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true }).catch(() => []);
  return entries.filter(e => e.isFile() && match.test(e.name))
    .map(e => join(e.parentPath, e.name));
}

// Where a feature's folder is. "core" is the project's own foundation and essentials.
export const dirOf = id => (id === 'core' ? 'core' : `features/${id}`);

export async function manifests() {
  const found = new Map();
  const core = await readFile(join('core', 'manifest.json'), 'utf8').catch(() => null);
  if (core) found.set('core', JSON.parse(core));
  for (const entry of await readdir('features', { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const text = await readFile(join('features', entry.name, 'manifest.json'), 'utf8').catch(() => null);
    found.set(entry.name, text && JSON.parse(text));
  }
  return found;
}

// A feature is on if it is enabled and everything it requires is on.
export function activeIds(found) {
  const on = new Set();
  for (let grew = true; grew;) {
    grew = false;
    for (const [id, m] of found) {
      if (on.has(id) || !m || m.enabled === false || !m.requires.every(need => on.has(need))) continue;
      on.add(id);
      grew = true;
    }
  }
  return on;
}

// Relative imports of a file, as project paths.
export async function imports(file) {
  const text = await readFile(file, 'utf8');
  const specs = text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g);
  return [...specs].map(m => normalize(join(dirname(file), m[1])));
}

// Tables each feature creates in its migrations.
export async function tables(ids) {
  const owner = new Map();
  for (const id of ids) {
    for (const file of await walk(join(dirOf(id), 'backend/db/migrations'), /\.sql$/)) {
      const text = await readFile(file, 'utf8');
      for (const m of text.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?"?(\w+)/gi)) owner.set(m[1], id);
    }
  }
  return owner;
}
