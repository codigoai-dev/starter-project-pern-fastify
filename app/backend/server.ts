// Starts the web server. `npm run dev` passes --dev; `npm start` serves the built files.
import { readFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

try { process.loadEnvFile('.env'); } catch { /* no .env file: use the environment */ }

const dev = process.argv.includes('--dev');
const port = Number(process.env.PORT ?? 3000);

if (dev) {
  // Vite serves the scripts and reloads server code; each fresh copy of handler.tsx gets its own Fastify app.
  const server = createHttpServer();
  const { createServer } = await import('vite');
  const vite = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: { server } } });
  const apps = new WeakMap<Function, Promise<any>>();
  server.on('request', (req, res) => vite.middlewares(req, res, async () => {
    try {
      const { createApp } = await vite.ssrLoadModule('/app/backend/handler.tsx');
      if (!apps.has(createApp)) {
        const template = (url: string) => vite.transformIndexHtml(url, readFileSync('index.html', 'utf8'));
        apps.set(createApp, createApp(template).then(async (app: any) => (await app.ready(), app)));
      }
      (await apps.get(createApp))!.routing(req, res);
    } catch (error) {
      vite.ssrFixStacktrace(error as Error);
      console.error(error);
      res.writeHead(500, { 'content-type': 'text/plain' }).end('Something went wrong.');
    }
  }));
  server.listen(port, () => console.log(`http://localhost:${port}`));
} else {
  const { createApp } = await import(pathToFileURL(resolve('dist/server/handler.js')).href);
  const template = readFileSync('dist/client/index.html', 'utf8');
  const app = await createApp(async () => template, resolve('dist/client'));
  await app.listen({ port, host: '0.0.0.0' });
  console.log(`http://localhost:${port}`);
}
