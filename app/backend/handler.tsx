// The web app: API routes, sitemap, robots, and server-rendered pages.
import { existsSync, readFileSync } from 'node:fs';
import formbody from '@fastify/formbody';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyError, type FastifyReply, type FastifyRequest } from 'fastify';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { HttpError } from '../../core/backend/http';
import { site } from '../../core/site';
import { pages } from '../../generated/features';
import { api, loaders } from '../../generated/server';
import { Slot } from '../../generated/slots';
import App, { type State } from '../frontend/App';
import { pageHead } from '../frontend/meta';
import { getUser } from '../session';
import { robots, sitemap } from '../sitemap';

const toRoute = (path: string) => path.replace(/\[(\w+)\]/g, ':$1');
const escape = (text: string) => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function head(state: State, path: string) {
  const { title, description, canonical } = pageHead(state, path);
  return [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}">`,
    canonical ? `<link rel="canonical" href="${escape(canonical)}">` : '<meta name="robots" content="noindex, nofollow">',
    renderToStaticMarkup(<Slot name="site.head" />),
  ].join('\n  ');
}

export async function createApp(template: (url: string) => Promise<string>, staticDir?: string) {
  const app = Fastify({ routerOptions: { ignoreTrailingSlash: true } });
  await app.register(formbody);
  // index.html is only the template for pages.
  if (staticDir) await app.register(fastifyStatic, { root: staticDir, wildcard: false, index: false, globIgnore: ['**/index.html'] });

  const pathOf = (request: FastifyRequest) => request.url.split('?')[0];

  // Refuse changes sent from another website.
  // The sender must match this request's scheme, host and port, or the public SITE_URL (for HTTPS proxies).
  app.addHook('onRequest', async (request, reply) => {
    const { origin, host } = request.headers;
    if (!origin || ['GET', 'HEAD', 'OPTIONS'].includes(request.method) || !pathOf(request).startsWith('/api/')) return;
    const from = URL.parse(origin)?.origin;
    const trusted = [`${request.protocol}://${host}`, site.url].map(address => URL.parse(address)?.origin);
    if (!from || !trusted.includes(from)) return reply.code(403).send({ error: 'Forbidden' });
  });

  const send = async (request: FastifyRequest, reply: FastifyReply, state: State) => {
    const path = pathOf(request);
    reply.code(state.status).header('vary', 'x-page');
    // In-place navigation asks for the page's data instead of HTML.
    if (request.headers['x-page']) {
      return reply.headers({ 'x-page': '1', 'cache-control': 'no-store' }).send({ state, head: pageHead(state, path) });
    }
    const json = JSON.stringify(state).replace(/</g, '\\u003c');
    return reply.type('text/html; charset=utf-8').send((await template(request.url))
      .replace('<!--head-->', () => head(state, path))
      .replace('<!--app-->', () => renderToString(<App {...state} />))
      .replace('<!--state-->', () => `<script type="application/json" id="state">${json}</script>`));
  };
  const blank = (status: number): State => ({ status, route: '', data: null, params: {}, user: null });

  app.setNotFoundHandler((request, reply) => pathOf(request).startsWith('/api/')
    ? reply.code(404).send({ error: 'Not found' })
    : send(request, reply, blank(404)));
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const status = error instanceof HttpError ? error.status : error.statusCode && error.statusCode < 500 ? error.statusCode : 500;
    if (status === 500) console.error(error);
    if (pathOf(request).startsWith('/api/')) return reply.code(status).send({ error: 'Request failed' });
    return send(request, reply, blank([401, 403, 404].includes(status) ? status : 500));
  });

  for (const { path, module } of api) {
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const) {
      const handler = module[method];
      if (handler) app.route({ method, url: toRoute(path), handler });
    }
  }

  app.get('/robots.txt', (_request, reply) => reply.type('text/plain; charset=utf-8').send(robots()));
  app.get('/sitemap.xml', (_request, reply) => reply.type('application/xml; charset=utf-8').send(sitemap()));
  // The bare-project manual. Delete welcome.html when you build the home page.
  if (existsSync('welcome.html')) {
    app.get('/', (_request, reply) => reply.type('text/html; charset=utf-8').send(readFileSync('welcome.html', 'utf8')));
  }

  for (const { path } of pages) {
    app.get(toRoute(path), async (request, reply) => {
      const params = request.params as Record<string, string>;
      const user = await getUser(request);
      const query = request.query as Record<string, unknown>;
      const loaded = (await loaders[path]?.({ params, query, user, req: request })) ?? null;
      // Make dates plain text, so server and browser render the same thing.
      const data = JSON.parse(JSON.stringify(loaded));
      return send(request, reply, { status: 200, route: path, data, params, user });
    });
  }
  return app;
}
