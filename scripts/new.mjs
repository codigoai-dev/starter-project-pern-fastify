// Creates a feature (or core pages: id "core") and what it contributes. Everything stays in its folder.
//   npm run new -- <feature>                              feature folder only
//   npm run new -- <feature> <page>                       public page at /<page>, in the menu
//   npm run new -- <feature> <page> --app                 app page (sidebar, noindex)
//   npm run new -- <feature> <page> --path '/docs/[slug]' choose the URL
//   npm run new -- <feature> --slot task.aside            show something in a spot another page offers
//   npm run new -- <feature> --api /api/tasks             API route
//   ... --data                                            give the page a server loader
//   ... --requires tracker,team                           features this one depends on
import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { dirOf, manifests } from './project.mjs';
import { register } from './registry.mjs';

const args = process.argv.slice(2);
const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const app = args.includes('--app');
const urlArg = option('--path');
const slot = option('--slot');
const apiPath = option('--api');
const withData = args.includes('--data');
const requires = (option('--requires') ?? '').split(',').filter(Boolean);
const [id, page] = args.filter((a, i) => !a.startsWith('--') && !['--path', '--slot', '--api', '--requires'].includes(args[i - 1]));

const fail = message => { console.error(message); process.exit(1); };
const valid = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
if (!id || !valid.test(id) || (page && !valid.test(page))) {
  fail('Usage: npm run new -- <feature> [page] [--app] [--path /url] [--slot name] [--api /api/x] [--data] [--requires a,b]');
}
const pascal = text => text.split(/[^a-z0-9]+/i).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join('');
const exists = path => access(path).then(() => true, () => false);
const create = async (file, text) => {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
  console.log(`created ${file}`);
};

const found = await manifests();
for (const need of requires) if (need === id || !found.get(need)) fail(`--requires: no feature "${need}". Create it first.`);
const dir = dirOf(id);
const manifest = found.get(id) ?? { id, enabled: true, requires: [], pages: [] };
manifest.requires = [...new Set([...manifest.requires, ...requires])];
const everyPage = [...found.values()].flatMap(m => m?.pages ?? []);
const styles = join(dir, 'frontend', 'styles', `${id}.css`);
const files = []; // written only after every check has passed

if (page) {
  const url = urlArg ?? `/${page}`;
  if (!url.startsWith('/')) fail('--path must start with /');
  if (everyPage.some(p => p.path === url)) fail(`${url} is already served by a feature.`);
  const component = `${pascal(page)}Page`;
  const file = join(dir, 'frontend', 'pages', `${component}.tsx`);
  if (await exists(file)) fail(`${file} already exists.`);

  const label = page.split('-').join(' ').replace(/^./, c => c.toUpperCase());
  const params = [...url.matchAll(/\[(\w+)\]/g)].map(m => m[1]);
  const meta = params.length
    ? `export const meta = () => ({ title: 'TODO: title from the data', description: 'TODO: one sentence.' });`
    : `export const metadata = { title: '${label}'${app ? '' : `, description: 'TODO: one sentence.'`} };`;
  files.push([file, `import '../styles/${id}.css';\n\n${meta}\n\nexport default function ${component}() {\n  return <h1>${label}</h1>;\n}\n`]);
  const loader = withData || params.length ? page : undefined;
  if (loader) {
    const source = join(dir, 'backend', 'loaders', `${loader}.ts`);
    const http = relative(dirname(source), 'core/backend/http');
    if (await exists(source)) fail(`${source} already exists.`);
    files.push([source, `import type { Context } from '${http}';\n\n// Runs on the server. What it returns reaches the page as \`data\`, and the browser.\nexport default async function load(_context: Context) {\n  return {};\n}\n`]);
  }

  const entry = { path: url, label, area: app ? 'app' : 'public', component, ...(loader ? { loader } : {}) };
  if (!params.length) {
    entry.nav = Math.max(0, ...everyPage.filter(p => p.nav !== undefined && p.nav < 90).map(p => p.nav)) + 10;
  }
  manifest.pages.push(entry);
}

if (slot) {
  const component = pascal(`${id}-${slot}`);
  const file = join(dir, 'frontend', 'components', `${component}.tsx`);
  if (await exists(file)) fail(`${file} already exists.`);
  files.push([file, `import '../styles/${id}.css';\n\n// Receives what the "${slot}" spot passes in.\nexport default function ${component}() {\n  return <section className="${id}-part">${id}</section>;\n}\n`]);
  manifest.slots = [...(manifest.slots ?? []), { name: slot, component, order: 100 }];
}

if (apiPath) {
  if (!apiPath.startsWith('/api/')) fail('--api must start with /api/');
  const handler = apiPath.split('/').filter(p => p && !p.startsWith('[')).pop();
  const file = join(dir, 'backend', 'api', `${handler}.ts`);
  if (await exists(file)) fail(`${file} already exists.`);
  files.push([file, `import type { FastifyReply, FastifyRequest } from 'fastify';\n\nexport async function GET(_request: FastifyRequest, _reply: FastifyReply) {\n  return { ok: true };\n}\n`]);
  manifest.api = [...(manifest.api ?? []), { path: apiPath, handler }];
}

if ((page || slot) && !(await exists(styles))) {
  files.unshift([styles, `/* Styles for the ${id} feature. Prefix class names with "${id}-". */\n`]);
}
await create(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
for (const [file, text] of files) await create(file, text);
await register();
