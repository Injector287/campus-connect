# Database Schema & Migrations

Flow uses **Prisma 6** (`prisma/schema.prisma`) with a dual-provider setup so developers can work locally with SQLite while deploying to Neon Serverless PostgreSQL on Vercel.

## Switching Providers

- **Local SQLite**: `npm run use-sqlite` (runs `scripts/use-sqlite.js`)
- **Production PostgreSQL**: `npm run use-postgres` (runs `scripts/use-postgres.js`)

`src/lib/db.js` automatically selects `@prisma/adapter-neon` (`PrismaNeonHttp`) when `process.env.VERCEL && process.env.POSTGRES_PRISMA_URL` are set, and uses standard `PrismaClient` otherwise.

## Models

### `User`
Stores authentication state, access control, UI preferences, and per-section JSON caches.
- `id` (`String`, UUID PK)
- `registerNum` (`String`, unique, normalized `YY-DDD-RRR`)
- `password` (`String`, AES-256-CBC encrypted via `src/utils/crypto.js`)
- `role`: `"USER"` | `"ADMIN"` (default `"USER"`)
- `status`: `"ACTIVE"` | `"APPROVED"` | `"BANNED"` (schema default `"ACTIVE"`)
- `sessionVersion`: `Int` (default `1`; increment to force-logout a user)
- `mobileNav`: `String?` (JSON array of customized mobile bottom-nav hrefs)
- `lastSyncDashboard`, `lastSyncFinance`, `lastSyncGrades`, `lastSyncLibrary`, `lastSyncSubjects`, `lastSyncProfile`, `lastSyncLeaves`: `DateTime?`
- `dashboardCache`, `financeCache`, `gradesCache`, `libraryCache`, `subjectsCache`, `profileCache`, `leavesCache`: `String?` (JSON blobs)

### `SubjectAlias`
Per-user custom display names for subjects in the timetable.
- `userId`, `subject`, `alias`, `updatedAt`
- Unique constraint: `@@unique([userId, subject])`

### `UserTimetable`
Personal timetable slot overrides submitted by a student.
- `userId`, `classId`, `dayOrder` (`"1"`–`"6"`), `period` (`"1"`–`"5"`), `subject`, `updatedAt`
- Unique constraint: `@@unique([userId, dayOrder, period])`
- Index: `@@index([classId, dayOrder, period])`

### `ClassTimetable`
Aggregated class-wide timetable consensus computed by `runConsensusEngine()`.
- `classId`, `dayOrder`, `period`, `subject`, `consensusCount`, `updatedAt`
- Unique constraint: `@@unique([classId, dayOrder, period])`

### `Setting`
Global key-value store. Currently used keys:
- `ACCESS_MODE`: `"BLACKLIST"` or `"WHITELIST"`
- `GLOBAL_WEATHER_CACHE`: JSON string of Open-Meteo weather data (1-hour TTL)

### `Announcement`
Admin-published notices (`title`, `content`, `targetRole` = `"ALL"` | `"USER"` | `"ADMIN"`, `createdAt`).

### `Suggestion`
User-submitted feedback (`userId`, `content`, `adminReply`, `createdAt`, `repliedAt`), indexed by `createdAt`.

## Seeding
Run `npx prisma db seed` (`prisma/seed.js`) to upsert the default admin user (`25-UCS-003`, `role: 'ADMIN'`, `status: 'APPROVED'`).
