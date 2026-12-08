// Moves everything that uses one version of a feature to the other: npm run switch -- tasks tasks-v2
// Run it with the names reversed to switch back.
import { access, readFile, writeFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { imports, manifests, walk } from './project.mjs';
import { register } from './registry.mjs';

const fail = message => { console.error(message); process.exit(1); };
const exists = path => access(path).then(() => true, () => false);
const [from, to] = process.argv.slice(2);
const found = await manifests();
const a = found.get(from);
const b = found.get(to);
if (!a || !b || (a.replaces !== to && b.replaces !== from)) {
  fail('Usage: npm run switch -- <current> <other>, where one was made from the other with `npm run replace`.');
}

// Work out every change first, so a missing file leaves the project untouched.
const files = [...(await walk('app', /\.(ts|tsx)$/)), ...(await walk('features', /\.(ts|tsx)$/))]
  .filter(f => !['features' + sep + from, 'features' + sep + to].some(d => f.startsWith(d + sep)));
const edits = [];
const missing = [];
for (const file of files) {
  const text = await readFile(file, 'utf8');
  const next = text
    .replace(new RegExp(`((?:from|import)\\s*\\(?\\s*['"](?:\\.\\./)+(?:features/)?)${from}(?=[/'"])`, 'g'), `$1${to}`)
    .replace(new RegExp(`isEnabled\\((['"])${from}\\1\\)`, 'g'), `isEnabled($1${to}$1)`);
  if (next === text) continue;
  for (const [, spec] of next.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
    if (!spec.includes(`/${to}`)) continue;
    const target = join(file, '..', spec);
    const ok = await Promise.all(['', '.ts', '.tsx', '/index.ts'].map(e => exists(target + e)));
    if (!ok.some(Boolean)) missing.push(`${file} needs ${target}`);
  }
  edits.push([file, next]);
}
if (missing.length) fail(`Not switched, nothing changed:\n  ${missing.join('\n  ')}`);

for (const [file, text] of edits) {
  await writeFile(file, text);
  console.log(`updated ${file}`);
}
for (const [id, manifest] of found) {
  if (!manifest) continue;
  if (id === from) manifest.enabled = false;
  else if (id === to) manifest.enabled = true;
  else if (manifest.requires.includes(from)) manifest.requires = manifest.requires.map(n => (n === from ? to : n));
  else continue;
  await writeFile(join('features', id, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}
await register();
console.log(`"${to}" is on, "${from}" is off. Then: npm run migrate && npm run build`);
