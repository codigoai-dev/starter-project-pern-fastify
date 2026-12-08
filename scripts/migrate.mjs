// Runs plain SQL once each: core migrations, then every feature's backend/db/migrations/*.sql (required features
// first), then every feature's backend/db/seed.sql. Applied files are recorded in the schema_migrations table.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';

try { process.loadEnvFile('.env'); } catch { /* no .env file: use the environment */ }

const url = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/app';
const read = path => readFile(path, 'utf8').catch(() => null);

async function sqlFiles(dir, prefix) {
  const names = await readdir(dir).catch(() => []);
  return Promise.all(names.filter(n => n.endsWith('.sql')).sort()
    .map(async n => ({ id: `${prefix}/${n.slice(0, -4)}`, sql: await readFile(join(dir, n), 'utf8') })));
}

// Feature ids, required ones first.
async function features() {
  const manifests = [];
  for (const entry of await readdir('features', { withFileTypes: true })) {
    if (entry.isDirectory()) manifests.push(JSON.parse(await readFile(join('features', entry.name, 'manifest.json'), 'utf8')));
  }
  const ordered = [];
  const visit = (m, seen = new Set()) => {
    if (!m || ordered.includes(m.id) || seen.has(m.id)) return;
    seen.add(m.id);
    for (const need of [...m.requires, ...(m.replaces ? [m.replaces] : [])]) visit(manifests.find(o => o.id === need), seen);
    ordered.push(m.id);
  };
  manifests.sort((a, b) => a.id.localeCompare(b.id)).forEach(m => visit(m));
  return ordered;
}

const ids = await features();
const list = await sqlFiles('core/backend/db/migrations', 'core');
const coreSeed = await read('core/backend/db/seed.sql');
if (coreSeed) list.push({ id: 'core/seed', sql: coreSeed });
for (const id of ids) list.push(...(await sqlFiles(join('features', id, 'backend/db/migrations'), id)));
for (const id of ids) {
  const seed = await read(join('features', id, 'backend/db/seed.sql'));
  if (seed) list.push({ id: `${id}/seed`, sql: seed });
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  // A second run waits here until the first finishes. Released when the connection closes.
  await client.query("select pg_advisory_lock(hashtext('migrate'))");
  await client.query('create table if not exists schema_migrations (id text primary key, applied_at timestamptz not null default now())');
  const applied = new Set((await client.query('select id from schema_migrations')).rows.map(r => r.id));
  let count = 0;
  for (const m of list) {
    if (applied.has(m.id)) continue;
    await client.query('begin');
    try {
      await client.query(m.sql);
      await client.query('insert into schema_migrations (id) values ($1)', [m.id]);
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw new Error(`${m.id} failed: ${error.message}`);
    }
    console.log(`applied ${m.id}`);
    count++;
  }
  console.log(count ? `Done: ${count} applied.` : 'Up to date.');
} finally {
  await client.end();
}
