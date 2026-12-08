// Starts a new version of a feature beside the old one: npm run replace -- tasks tasks-v2
// Copies the code, not the database folder. The new version starts disabled; `npm run switch` turns it on.
import { cp, readFile, writeFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { manifests, walk } from './project.mjs';
import { register } from './registry.mjs';

const fail = message => { console.error(message); process.exit(1); };
const [from, to] = process.argv.slice(2);
const found = await manifests();
if (from === 'core') fail('Core cannot be replaced.');
if (!found.has(from) || !to || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(to)) fail('Usage: npm run replace -- <feature> <new-name>');
if (found.has(to)) fail(`features/${to} already exists.`);

const source = join('features', from);
const skip = join(source, 'backend', 'db');
await cp(source, join('features', to), { recursive: true, filter: p => p !== skip && !p.startsWith(skip + sep) });

// The copy serves its own files from its own URL.
for (const path of await walk(join('features', to), /\.(ts|tsx|css)$/)) {
  const text = await readFile(path, 'utf8');
  if (text.includes(`/gen/${from}/`)) await writeFile(path, text.replaceAll(`/gen/${from}/`, `/gen/${to}/`));
}

const file = join('features', to, 'manifest.json');
const manifest = JSON.parse(await readFile(file, 'utf8'));
Object.assign(manifest, { id: to, enabled: false, replaces: from });
await writeFile(file, JSON.stringify(manifest, null, 2) + '\n');
await register();
console.log(`created features/${to}/ (disabled). Change it, put new migrations in its backend/db/migrations/,`);
console.log(`then: npm run switch -- ${from} ${to}`);
