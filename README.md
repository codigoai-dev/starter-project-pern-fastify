# Free Fastify + React + PostgreSQL Starter Template

A free Fastify + React + PostgreSQL starter template and boilerplate for building websites or web apps with an AI coding agent. The starter project separates app wiring, core capabilities and optional features. A skeleton, not a finished product: no theme, content or optional features are included.

[Free Fastify + React + PostgreSQL starter template: details and setup](https://codigoai.dev/library/stacks/pern-fastify).

Related: [PERN](https://github.com/codigoai-dev/starter-project-pern) · [Next.js + PostgreSQL](https://github.com/codigoai-dev/starter-project-nextjs-postgres) · [React + FastAPI](https://github.com/codigoai-dev/starter-project-react-fastapi-postgres) · [All starter templates](https://codigoai.dev/library/stacks).

It keeps code in the right place. It doesn't check that the code works or is secure, so review what gets built.

**Stack:** PostgreSQL (`pg`), Fastify, React, Node.js 24+, in TypeScript, built with Vite. Pages are rendered on the server. Six runtime dependencies, no UI library or ORM.

**Build tool:** Vite comes set up. You can replace it: change `app/backend/server.ts`, `vite.config.ts`, the build commands in `package.json` and the `vite/client` type in `tsconfig.json`. `core/` and `features/` stay as they are.

## Structure

```
app/        wiring only: server, page rendering, menu, sitemap, error messages
core/       the project's essentials (home, products, checkout...) plus shared plumbing
features/   optional extras, one folder each (a payment method, reviews, a blog)
scripts/    new, remove, replace, switch, migrate, check
```

- **Core** is what the project can't work without. It works on its own.
- **Features** can be added, removed, turned off or swapped. They use core; core never uses them. A feature fills slots that core pages offer.
- Core and every feature have the same shape: `manifest.json`, `frontend/`, `backend/` (with `db/migrations`). The manifest creates the pages, menu links, icons and slot content, so nothing is wired by hand.
- Why: files have assigned places, changes stay inside one folder, parts can be removed or replaced safely, and people can work on separate features without conflicts. The build checks these rules.

## Run

Needs Node.js 24 or newer, and PostgreSQL once you store data.

```bash
git clone https://github.com/codigoai-dev/starter-project-pern-fastify.git
cd starter-project-pern-fastify
npm install
npm run dev
```

Open http://localhost:3000 for a short manual page (`welcome.html`). Delete it when you build the home page. For production: `npm run build`, then `npm run start`.

Behind a proxy that handles HTTPS, set `SITE_URL` to the public address, or form posts to your API are refused.

## Add things

```bash
npm run new -- core products products   # a core page
npm run new -- pay-card --slot checkout.payment   # a feature that fills a slot
npm run new -- docs docs                # a feature with a public page
npm run remove -- docs                  # remove a feature cleanly
```

Turn a feature off with `"enabled": false` in its manifest. Upgrade one beside the working version with `npm run replace` and `npm run switch`.

## Database

```bash
cp .env.example .env     # edit DATABASE_URL if yours differs
npm run migrate          # creates tables and loads any sample data
```

No PostgreSQL yet? Install it from postgresql.org, or with Docker: `docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=app postgres`.

## Where things go

- Site name, description, private mode: `core/site.ts` (`mode: 'private'` keeps the whole project out of search engines).
- Colors, fonts, spacing, error-page look: `core/frontend/styles/theme.css`.
- Menu and footer markup: `core/frontend/shell/`.
- Fixed text or data: `content/` in the module. Tests: `*.test.ts` beside the code.
- Agents: read `AGENTS.md`.

## License

MIT, see `LICENSE`. Made by Aileen Suarez. See more at [codigoai.dev](https://codigoai.dev).
