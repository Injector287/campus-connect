# Flow ERP Developer Documentation

Welcome to the **Flow** developer documentation. This folder is designed to help new and returning contributors understand how the application works end-to-end and how to safely extend or improve it.

## Guide Map

| Document | What You'll Learn |
| :--- | :--- |
| [Architecture & Auth Flow](./architecture.md) | How Flow authenticates against the Loyola ERP, encrypts credentials, manages sessions/access modes, and performs stale-while-revalidate background syncing. |
| [Database Schema & Migrations](./database.md) | Every Prisma model, field, relation, index, and how the SQLite / Neon PostgreSQL switcher works. |
| [API Reference](./api-reference.md) | All student and admin REST endpoints under `src/app/api/`, request/response shapes, and auth requirements. |
| [Frontend & Components Guide](./frontend-guide.md) | App Router layouts (`ClientLayout`, `AdminShell`), persistent `Calendar`, `CurrentPeriod`, `DashboardReminders`, SWR fetching, and CSS theming. |
| [Contributing & Testing](./contributing-and-testing.md) | Step-by-step recipe for adding a new ERP section, running Vitest & ESLint, and high-impact improvement opportunities. |
