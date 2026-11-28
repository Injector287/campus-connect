# Flow — Loyola College ERP Portal

**Flow** is a modern, fast, mobile-first Next.js wrapper for the Loyola College ERP (`https://erp.loyolacollege.edu`). It replaces slow, session-sensitive legacy `.jsp` pages with a responsive glassmorphism UI, intelligent stale-while-revalidate caching, automated background re-authentication, a crowdsourced class timetable, and an attendance "what-if" projection calculator.

## Tech Stack

- **Framework**: Next.js 16 (App Router) & React 19
- **Database / ORM**: Prisma 6 with SQLite (local development) or PostgreSQL via `@prisma/adapter-neon` (production / Vercel)
- **Data Fetching & Caching**: SWR (`swr`) on the client + Prisma JSON cache blobs + `next/server` `after()` background sync on the server
- **ERP Scraping & Parsing**: `axios`, `axios-cookiejar-support`, `tough-cookie`, `cheerio`
- **UI & Utilities**: `recharts`, `@dnd-kit/core` + `@dnd-kit/sortable`, `html2pdf.js`
- **Testing & Linting**: Vitest + Testing Library (`jsdom`), ESLint 9 (`eslint-config-next`)

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Create a `.env` file in the project root with:
- `DATABASE_URL` — SQLite file path (e.g. `file:./dev.db`) or PostgreSQL connection string.
- `POSTGRES_PRISMA_URL` — (Production/Vercel) Neon pooled connection string used by `@prisma/adapter-neon` in `src/lib/db.js`.
- `ERP_ENCRYPTION_KEY` — Secret passphrase used to derive the AES-256-CBC key in `src/utils/crypto.js` (falls back to a dev default if unset).

### 3. Choose your database provider
For local development with SQLite:
```bash
npm run use-sqlite
npx prisma db push
npx prisma db seed
```

For PostgreSQL (Neon):
```bash
npm run use-postgres
npx prisma db push
```

### 4. Run the development server
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

## Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Starts the Next.js development server. |
| `npm run build` | Generates the Prisma client and builds the Next.js production bundle. |
| `npm run start` | Starts the production Next.js server. |
| `npm run lint` | Runs ESLint across the codebase. |
| `npm run use-sqlite` | Switches `prisma/schema.prisma` to SQLite for local development. |
| `npm run use-postgres` | Switches `prisma/schema.prisma` to PostgreSQL + `driverAdapters` for Neon/Vercel. |
| `npx vitest run` | Runs unit tests (`src/utils/validation.test.js`, `src/app/api/login/route.test.js`). |

## Project Structure

```text
ERP/
├── calendar.json               # Academic calendar (working days, day orders, exams, fee dates)
├── prisma/
│   ├── schema.prisma           # Database models (User, Timetable, Setting, Announcement, etc.)
│   └── seed.js                 # Seeds the default ADMIN account
├── scripts/
│   ├── use-postgres.js         # Switches Prisma schema to PostgreSQL
│   └── use-sqlite.js           # Switches Prisma schema to SQLite
├── documentation/              # Detailed developer documentation
└── src/
    ├── proxy.js                # Root `/` redirect proxy for already-authenticated users
    ├── lib/
    │   ├── db.js               # Singleton Prisma client (Neon HTTP adapter / local Prisma)
    │   └── syncEngine.js       # Server-side ERP fetch + parse + DB cache updaters
    ├── hooks/
    │   └── useTabState.js      # URL query-param-synced tab state hook
    ├── utils/                  # Auth, crypto, cache TTL, HTML parsers, attendance math, validation
    ├── components/             # Shared UI (Calendar, CurrentPeriod, DashboardReminders, etc.)
    └── app/
        ├── page.js             # Login page (`/`)
        ├── admin/              # Admin console (`/admin/*`)
        ├── dashboard/          # Student portal (`/dashboard/*`)
        └── api/                # Next.js Route Handlers (`/api/*`)
```

## Documentation

For in-depth guides on extending and improving Flow, see the [`documentation/`](./documentation/README.md) folder:

- [Documentation Index](./documentation/README.md)
- [Architecture & Auth Flow](./documentation/architecture.md)
- [Database Schema & Migrations](./documentation/database.md)
- [API Reference](./documentation/api-reference.md)
- [Frontend & Components Guide](./documentation/frontend-guide.md)
- [Contributing, Testing & Improvement Ideas](./documentation/contributing-and-testing.md)
