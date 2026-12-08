# pern-fastify: agent guide

PostgreSQL + Fastify + React (server-rendered by Vite) + Node, in TypeScript. A skeleton: a map of where files go, not a prebuilt product. No theme, content or feature is included; add only what this user needs. The architecture is decided and wired: don't redesign it. Generate files, then write the code inside them. Read only the modules you're working on and what they import; inspect `scripts/` only when changing or troubleshooting the tooling.

## Architecture contract
- `app/`: wiring only.
- `core/`: what the product can't work without, plus shared plumbing. Works on its own.
- `features/<name>/`: optional extras that use core (never listed in `requires`) and plug into slots that core pages offer.
- Core never imports from `features/` or `app/`. Its only permitted generated import is `Slot` from `generated/slots`.
- Core and features share one shape (see Feature folder); create only what you need.
- Before building, state the core/feature split. When reviewing, judge against these rules.

## 1. Decide
- **Read first:** `README.md`, `core/manifest.json` and any `features/*/manifest.json`. Extend what exists before making something similar.
- **Clear request:** build. State any assumptions in one line.
- **Unknown what to build:** ask one open question ("What do you want to build? Include anything you've decided; skip what you don't know") and nothing else.
- **Thin or unsure:** reply with a short plan (what you understood, the look, pages in one line each) ending "Say go, or tell me what to change."
- Ask only what users see and feel, never how to build it. Never send a list of questions.
- **Sort the project** (a shop: home, products, cart and checkout are core; each payment method and reviews are
  features; checkout offers a `checkout.payment` slot). Never an "essential feature".

## 2. Set up
- `npm install`
- **Database:** copy `.env.example` to `.env` (if missing) and set `DATABASE_URL`. No PostgreSQL available: tell the user (`README.md` has setup options); don't install it unasked.
- **Site:** set `name`, `description`, `url` in `core/site.ts`. Internal tool or private app: also `mode: 'private'`.

## 3. Build
Build core first, then features. Essentials belong in core; optional capabilities get their own feature folder. Build each in this order: migrations and seed → queries, loaders and API → UI.

```bash
npm run new -- core home --path /             # core page: the home page
npm run new -- core products products         # core page /products (core is created the same way as a feature)
npm run new -- pay-card --slot checkout.payment   # feature that fills a slot a core page offers
npm run new -- docs docs                      # feature with a public page /docs, in the menu
npm run new -- tracker board --app            # app page /board (sidebar, never indexed)
npm run new -- docs article --path '/docs/[slug]'
npm run new -- reports reports --app --requires tracker        # depends on tracker
npm run new -- comments --slot task.aside --requires tracker   # shows on another feature's page
npm run new -- tracker --api /api/tasks       # API route
npm run new -- core orders orders --data      # page with a server loader
npm run migrate                               # tables, then seed data
npm run dev
```

### Core
Same shape as a feature (sample data: `core/backend/db/seed.sql`). Its pages and APIs use the same manifest and
`npm run new -- core ...`. Core is always on and can't be removed or replaced.

### Feature folder
```
features/<f>/
├── manifest.json
├── icon.svg, public/         # optional; public/x.png is served at /gen/<f>/x.png
├── content/                  # fixed text and data as .ts (plans, docs copy), imported by pages
├── frontend/pages/ components/ styles/<f>.css
└── backend/loaders/, api/, db.ts, lib/, db/migrations/0001_name.sql, db/seed.sql, index.ts
```
- `lib/`: plain logic (validation, calculations). Tests: `*.test.ts` beside the code; `npm test` runs them.

### Manifest
The build creates routes, menu links, icons and slot content from it. `npm run new` writes it.

```json
{ "id": "reports", "enabled": true, "requires": ["tracker"],
  "pages": [{ "path": "/reports", "label": "Reports", "area": "app", "component": "ReportsPage",
              "loader": "reports", "nav": 30, "icon": "icon.svg" }],
  "slots": [{ "name": "task.aside", "component": "TaskTime", "order": 20 }],
  "api": [{ "path": "/api/reports", "handler": "reports" }] }
```

- `component`: a file in `frontend/pages/` (pages) or `frontend/components/` (slots).
- `loader`: a file in `backend/loaders/` that returns the page's data.
- `handler`: a file in `backend/api/` exporting `GET`, `POST`, …. API paths start with `/api/`.
- `area`: `public` or `app`. `nav`: menu order (omit to hide). `indexable`: true by default for public.
- `icon`: a plain SVG using `currentColor`.
- Unknown fields fail the build. To add one, also write what reads it (`scripts/registry.mjs`, then where it shows).

### Slots
A named spot that any number of features fill. Offer one where others are likely to add things:

```tsx
import { Slot } from '../../../generated/slots';
<Slot name="task.aside" taskId={task.id} />
```

- Built in: `site.header`, `site.footer` (public pages), `site.head` (tags and scripts only; never title, description or canonical).
- Slot parts render on the server and in the browser: they get props from the page, or fetch their own API.

### Using another feature
Only when yours can't work without it, or uses its data.
- List it in `requires`. One way only; no cycles.
- Import only its entry point, which exports just what is needed:
  `features/tracker/backend/index.ts` → `export { listTasks } from './db';`
  `import { listTasks } from '../../tracker/backend';`
- Never query its tables. A foreign key to them is fine.

### Code
- A page (`frontend/pages/`) is a React component given `{ data, params, user }` (type `PageProps` in `core/frontend/page`).
  It exports `metadata = { title, description, indexable? }`, or `meta({ data, params })`.
- It renders on the server and again in the browser, so no `window` or random values during render.
- A loader: `export default async function load({ params, query, user, req })`. Its result is sent to the browser:
  return only what the page may show (it arrives as JSON: dates are strings). Not found or not allowed: `throw new HttpError(404)` (`core/backend/http`).
- Frontend never imports backend code (types are fine).
- An API handler is Fastify: `export async function POST(request, reply)`; what it returns is sent. A plain `<form method="post">` or `fetch` calls it;
  after a form post, `return reply.redirect('/page', 303)`.
- `core/backend/db/client`: `query<Row>(sql, params)` returns rows; `transaction(async db => { await db.query(sql, params) })`.
- `core/site`: `site.name`, `.description`, `.url`, `.mode`. It reaches the browser: no secrets.
- Tests run in plain Node: in tested files, write imports with the `.ts` extension.
- Layouts are already applied; pages render content only, with no `<main>`, menu or footer.
  - Public: `a.skip`, `header.bar > nav > a.brand + links`, `main#content.page` (64rem; override for full width), `footer.bar.foot`.
  - App: `div.app > aside.side > nav > a.brand + links`, `main.work`. `base.css` covers layout, focus, `.form .row .table`.
- Links are plain `<a href>`. The first load is server-rendered; after that `app/frontend/Router.tsx` swaps the page and
  keeps the menu and footer. Forms reload the page.

### Outside features
| What | Where |
| --- | --- |
| Components used by several features | `core/frontend/components/` |
| Shared colors, type, basics | `core/frontend/styles/theme.css` |
| Menu, footer, sidebar markup | `core/frontend/shell/` |
| Home page | Delete `welcome.html` (the bare-project manual), then `npm run new -- core home --path /`; offer slots there |
| Sitemap URLs for `[slug]` pages | `extra` in `app/sitemap.ts` |
| Signed-in user (`user` in pages and loaders) | `app/session.ts`, calling your login feature |
| Error pages (404, 401, 403, 500) | Messages in `app/frontend/App.tsx`, markup in `core/frontend/shell/ErrorPage.tsx`. Style `.error-page` and `.error-code` in `theme.css`. Keep messages fixed; never show error details |

## 4. Rules
SEO, semantics and security apply even when the user never mentions them. The starter's checks are a baseline, not complete protection.

- **Isolation:** a feature edits only `features/<f>/`; core work stays in `core/`. Never edit `generated/` or `(gen)/` folders.
- **Public pages (SEO):** server-rendered, unique title and description, canonical, sitemap, crawlable links, fast.
- **All pages:** one `<h1>`, ordered headings, semantic elements, labels, alt text, keyboard use, contrast, phones.
- **Security:** treat every loader and API route as public: check who may do it, on the server. Validate input,
  parameterized SQL only, no unsanitized HTML, send the browser only the data it needs, limit repeated attempts
  on logins and public forms, secrets in `.env` (never committed).
- **Login** (only if asked): build it as a feature, `auth`. Hash passwords (`node:crypto` scrypt), use httpOnly,
  SameSite=Lax session cookies, no open sign-up unless asked. Export a `requireUser()` from its `backend/index.ts`; features
  call it in every protected loader and API, and list `auth` in `requires`.
- Free by default: no paid or third-party service or script unless asked. No unneeded dependencies or duplicate code. Delete what you don't use.

## 5. Design
The starter has no look of its own, on purpose. Design one for this product; aim for a polished commercial product:
- A clear direction with its own palette, type scale, spacing, depth and accent. Light, dark or both.
- Strong hierarchy: marketing pages need a real hero and varied sections; app screens need density and clear states.
- Style hover, focus, active, empty, loading and error states. No raw browser controls.
- Free system or self-hosted fonts; no UI library unless asked.

## 6. Done when
- `npm run build` and `npm test` pass. Show the result with `npm run start` (minified), not the dev server.
- You ran it, loaded every page with no console or server errors, and checked desktop and phone width.
- `welcome.html` is deleted (the home page replaces it), unless the user wants to keep the manual.
- `README.md` is updated, and the user has the link and the run command.

## Only when asked
- **Turn a feature off:** `"enabled": false`. Its pages, APIs, links and slot content disappear; features requiring it go off too; data stays. Turning off a login feature can leave pages open.
- **Remove:** `npm run remove -- <f>` (never delete by hand). Refused while others require it. It lists what is left to edit and the SQL to drop data. Back up data worth keeping first.
- **Upgrade beside the working version** (small fixes: just edit it):
  1. `npm run replace -- tasks tasks-v2` (a disabled copy).
  2. Change the copy, keeping file names and `index.ts` exports. Add only new, additive migrations.
  3. `npm run switch -- tasks tasks-v2`, then migrate and build. Reverse the names to go back.
  4. Once proven, `npm run remove -- tasks` (its migrations are kept).
