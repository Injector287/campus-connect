# Architecture & Authentication Flow

Flow acts as an intelligent, caching middleware between students' browsers and the upstream Loyola College ERP (`https://erp.loyolacollege.edu`).

## 1. High-Level Request Lifecycle

```text
Browser (React / SWR)
   │  GET /api/dashboard
   ▼
Next.js Route Handler
   ├─► hasValidWhitelistedSession() ──► Checks cookies + DB User + ACCESS_MODE + sessionVersion
   ├─► getCacheStatus(lastSync)     ──► Decides if cache is fresh, stale, or in 5-min cooldown
   │
   ├── [Cache Fresh] ─────────────────► Returns JSON from User.*Cache immediately
   ├── [Cache Stale, normal load] ────► Updates lastSync* mutex, schedules after(sync*()), returns stale cache
   └── [No Cache or ?force=true] ─────► Awaits sync*() synchronously and returns fresh JSON
```

## 2. Authentication & Session Security

### Login Flow (`POST /api/login`)
1. **Input Normalization**: `normalizeUsername()` (`src/utils/auth.js`) converts register numbers like `25ucs003` into canonical `25-UCS-003` (`YY-DDD-RRR`).
2. **Access Control**: Reads `ACCESS_MODE` from the `Setting` table (defaults to `BLACKLIST`):
   - `WHITELIST`: Only users with `status === 'APPROVED'` or `role === 'ADMIN'` may log in.
   - `BLACKLIST`: Any valid ERP user may log in unless `status === 'BANNED'`.
3. **Upstream ERP Handshake**:
   - Requests `youLogin.jsp` with an isolated `tough-cookie` `CookieJar`.
   - Fetches the CAPTCHA text from `/loyolaonline/captchas`.
   - Submits the form payload (`txtAN`, `txtSK`, `ccode`, etc.) and checks the HTML for error strings (`Invalid`, `incorrect`, `Wrong`).
4. **Cookies Issued** (all `httpOnly`, `sameSite: 'lax'`, `path: '/'`, `secure` in production):
   - `JSESSIONID`: Upstream Tomcat session ID.
   - `ERP_USERNAME`: Normalized register number.
   - `ERP_AUTH_VERSION`: Matches `User.sessionVersion` in Prisma (enables admin "Force Logout" by incrementing `sessionVersion`).
5. **Credential Storage**: Encrypts the user's password with **AES-256-CBC** (`src/utils/crypto.js`) and upserts the `User` row so background syncs can re-authenticate transparently when `JSESSIONID` expires.

### Session Validation (`hasValidWhitelistedSession`)
Every protected API route calls `hasValidWhitelistedSession(request)` (`src/utils/auth.js`), which verifies:
- `ERP_USERNAME` and `ERP_AUTH_VERSION` cookies exist.
- The user exists in Prisma and passes `ACCESS_MODE` (`APPROVED`/`ADMIN` in `WHITELIST`, not `BANNED` in `BLACKLIST`).
- `parseInt(cookieVersion, 10) === user.sessionVersion`.
- On failure, `unauthorizedResponse()` clears all auth cookies and returns `401`.

### Root Redirect (`src/proxy.js`)
The `proxy(request)` handler intercepts `/` and redirects to `/dashboard` if `ERP_USERNAME` or `JSESSIONID` cookies are present.

## 3. Caching & Sync Engine

### Cache Policy (`src/utils/cacheManager.js`)
- **Forced Refresh (`?force=true`)**: Enforces a **5-minute cooldown** (`COOLDOWN_MINUTES = 5`) to prevent spamming the upstream ERP.
- **College Hours (IST 08:15 – 18:30)**: Auto-syncs in the background if data is **>= 60 minutes** old.
- **Off-Hours**: Auto-syncs if the cache is **> 14 hours** old, or if it is past 18:30 IST and the last sync occurred before 18:30 IST (final end-of-day sync).

### Sync Engine (`src/lib/syncEngine.js`)
Provides `syncDashboard`, `syncFinance`, `syncGrades`, `syncLibrary`, `syncSubjects`, `syncProfile`, and `syncLeaves`. Each function:
1. Looks up the user in Prisma and decrypts their password.
2. Calls `loginToERP()` (`src/utils/erpFetch.js`) to obtain a fresh `JSESSIONID`.
3. Fetches the corresponding `.jsp` pages from `erp.loyolacollege.edu` (15s timeout).
4. Parses the HTML using Cheerio parsers in `src/utils/parsers.js`.
5. Saves the JSON string into `User.<section>Cache` and updates `User.lastSync<Section>`.

> **Mutex Pattern**: API routes optimistically update `lastSync<Section> = new Date()` *before* scheduling `after(() => sync<Section>(...))` so rapid page refreshes don't trigger duplicate concurrent ERP logins.

## 4. Crowdsourced Timetable Consensus (`src/app/api/timetable/route.js`)
- Derives `classId` from the student's register number (`24-UCS-061` -> `24-UCS-0`) or `profileCache`.
- Detects **Shift I** vs **Shift II** timings from `profile.course`.
- Merges 3 layers: `src/utils/timetable.json` (default) -> `ClassTimetable` (class consensus) -> `UserTimetable` (personal overrides) + `SubjectAlias` (custom short names).
- When a student saves an override, `runConsensusEngine()` counts `UserTimetable` votes for `(classId, dayOrder, period)`. If >= 3 students agree on one subject, `ClassTimetable` is updated; if >= 3 students agree on *multiple* competing subjects, it marks the slot `"Elective (Tap to Select)"`.
