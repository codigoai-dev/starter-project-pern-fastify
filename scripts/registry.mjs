// Builds the wiring from core/manifest.json and features/*/manifest.json: pages, API routes, menu data, icons, slots
// and public files. Everything it writes is ignored by git. Runs on install, dev and build.
import { access, cp, mkdir, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { activeIds, dirOf, manifests } from './project.mjs';

const header = '// Generated from core/manifest.json and features/*/manifest.json. Do not edit.\n';
const fail = message => { throw new Error(message); };
const exists = path => access(path).then(() => true, () => false);

async function put(file, text) {
  await mkdir(dirname(file), { recursive: true });
  if ((await readFile(file, 'utf8').catch(() => null)) !== text) await writeFile(file, text);
}

export async function register() {
  const found = await manifests();
  const on = activeIds(found);
  const ids = [...on].sort();
  for (const [id, m] of found) {
    if (m && m.enabled !== false && !on.has(id)) console.warn(`"${id}" is off: something it requires is disabled or missing.`);
  }

  const urls = new Map(); // url -> feature
  const claim = (url, id) => {
    const key = url.replace(/\[\w+\]/g, '[]');
    if (urls.has(key)) fail(`"${id}" and "${urls.get(key)}" both claim ${url}.`);
    urls.set(key, id);
  };
  const need = async file => ((await exists(file)) ? file : fail(`Missing ${file} (named in a manifest).`));
  const spec = file => `'../${file.replace(/\.tsx?$/, '')}'`;

  const pages = [];
  const slots = new Map();
  const views = { imports: '', entries: '' };
  const server = { imports: '', loaders: '', api: '' };
  let n = 0;
  for (const id of ids) {
    const m = found.get(id);
    for (const page of m.pages ?? []) {
      claim(page.path, id);
      if (page.path === '/' && (await exists('welcome.html'))) fail('"/" is still the welcome page. Delete welcome.html first.');
      const view = await need(join(dirOf(id), 'frontend/pages', `${page.component}.tsx`));
      views.imports += `import * as P${n} from ${spec(view)};\n`;
      views.entries += `  ${JSON.stringify(page.path)}: P${n},\n`;
      if (page.loader) {
        const loader = await need(join(dirOf(id), 'backend/loaders', `${page.loader}.ts`));
        server.imports += `import L${n} from ${spec(loader)};\n`;
        server.loaders += `  ${JSON.stringify(page.path)}: L${n},\n`;
      }
      n++;
      const svg = page.icon && (await readFile(join(dirOf(id), page.icon), 'utf8'));
      const { component, loader, ...info } = page;
      pages.push({ ...info, icon: svg ? svg.trim() : undefined, indexable: page.indexable ?? page.area === 'public', feature: id });
    }
    for (const api of m.api ?? []) {
      claim(api.path, id);
      if (!api.path.startsWith('/api/')) fail(`"${id}": API paths start with /api/ (got ${api.path}).`);
      const handler = await need(join(dirOf(id), 'backend/api', `${api.handler}.ts`));
      server.imports += `import * as A${n} from ${spec(handler)};\n`;
      server.api += `  { path: ${JSON.stringify(api.path)}, module: A${n} },\n`;
      n++;
    }
    for (const slot of m.slots ?? []) {
      if (!slots.has(slot.name)) slots.set(slot.name, []);
      slots.get(slot.name).push({ id, component: slot.component, order: slot.order ?? 100 });
    }
  }

  await put('generated/features.ts', `${header}
export type Page = {
  path: string; label: string; area: string; indexable: boolean; feature: string;
  nav?: number; icon?: string; role?: string;
};

export const pages: Page[] = ${JSON.stringify(pages, null, 2)};

const enabled: string[] = ${JSON.stringify(ids)};
export const isEnabled = (id: string) => enabled.includes(id);
`);

  await put('generated/views.ts', `${header}import type { ComponentType } from 'react';
import type { Metadata } from '../core/frontend/page';
${views.imports}
type View = { default: ComponentType<any>; metadata?: Metadata; meta?: (props: any) => Metadata };

export const views: Record<string, View> = {
${views.entries}};
`);

  await put('generated/server.ts', `${header}import type { RouteHandlerMethod } from 'fastify';
import type { Context } from '../core/backend/http';
${server.imports}
export const loaders: Record<string, (context: Context) => unknown> = {
${server.loaders}};

type Api = Partial<Record<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', RouteHandlerMethod>>;

export const api: { path: string; module: Api }[] = [
${server.api}];
`);

  const imported = [];
  const entries = [...slots].sort(([a], [b]) => a.localeCompare(b)).map(([name, list]) => {
    list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const names = list.map(item => {
      const local = `Slot${imported.length}`;
      imported.push(`import ${local} from '../${dirOf(item.id)}/frontend/components/${item.component}';\n`);
      return local;
    });
    return `\n  ${JSON.stringify(name)}: [${names.join(', ')}],`;
  });
  await put('generated/slots.tsx', `${header}import type { ComponentType } from 'react';
${imported.join('')}
const slots: Record<string, ComponentType<any>[]> = {${entries.join('')}${entries.length ? '\n' : ''}};

// A named spot that features fill. Renders nothing when no enabled feature uses it.
export function Slot({ name, ...props }: { name: string } & Record<string, unknown>) {
  return <>{(slots[name] ?? []).map((Part, i) => <Part key={i} {...props} />)}</>;
}
`);

  // A feature's own files, served from /gen/<feature>/...
  await rm('public/gen', { recursive: true, force: true });
  await rmdir('public').catch(() => {}); // only if now empty
  for (const id of ids) {
    await cp(join(dirOf(id), 'public'), join('public/gen', id), { recursive: true }).catch(e => {
      if (e.code !== 'ENOENT') throw e;
    });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await register().catch(e => { console.error(e.message); process.exit(1); });
}
