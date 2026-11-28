# API Reference

All routes live under `src/app/api/`. Unless noted otherwise, student routes require valid `ERP_USERNAME` + `ERP_AUTH_VERSION` cookies checked by `hasValidWhitelistedSession()`, and admin routes require `checkAdmin()` (`role === 'ADMIN'`).

## Authentication

| Endpoint | Method | Auth | Description |
| :--- | :--- | :--- | :--- |
| `/api/login` | `POST` | Public | Validates `{ username, password, stayLoggedIn }` against ERP, enforces `ACCESS_MODE`, sets HttpOnly cookies, and stores encrypted password. |
| `/api/logout` | `POST` | Public | Clears `JSESSIONID`, `ERP_CREDS`, `ERP_USERNAME`, and `ERP_AUTH_VERSION` cookies. |

## Student Data Endpoints (Cached)

These `GET` endpoints support `?force=true` (subject to a 5-minute cooldown) and return `{ success: true, ...data, isCached, lastSyncMinutesAgo, cooldownRemaining }`:

| Endpoint | Sync Function | Payload Summary |
| :--- | :--- | :--- |
| `/api/dashboard` | `syncDashboard` | `stats`, `allDays`, `subjectWise`, `outreachData`, `hasODColumn` |
| `/api/finance` | `syncFinance` | `due` (`status`, `data`), `history`, `transactions` |
| `/api/grades` | `syncGrades` | `internalMarks`, `examMarks`, `summary` (`totalCredits`, `acquiredCredits`, `remainingCredits`) |
| `/api/library` | `syncLibrary` | `booksInHand`, `activities`, `fines` |
| `/api/subjects` | `syncSubjects` | `categories` (grouped by course category) |
| `/api/profile` | `syncProfile` | `profile` (with base64 `photo`), `role`, `mobileNav` |
| `/api/leaves` | `syncLeaves` | `isError`, `errorMessage`, `history` |

## Interactive & Utility Endpoints

| Endpoint | Method | Auth | Description |
| :--- | :--- | :--- | :--- |
| `/api/leaves` | `POST` | Session | Submits leave form fields (`txtFromDate`, `txtToDate`, `txtnoofDays`, `txtReason`, `txtAssigment`, `hdnLeaveType`) to `printLeaveApplication.jsp` and returns the PDF/HTML response. |
| `/api/finance/pay` | `GET` | Cookie | Redirects to `studentFeeDueDetails.jsp;jsessionid=...` on the upstream ERP. |
| `/api/finance/receipt` | `GET` | Session | Proxies `?url=...` from the ERP, injects `<base>` and `onload="window.print();"` for HTML receipts. |
| `/api/profile/nav` | `POST` | Session | Saves `{ mobileNav: string[] }` to `User.mobileNav`. |
| `/api/timetable` | `GET` | Session | Returns merged `timetable`, `timings` (Shift I/II), `userOverrides`, and `aliases`. |
| `/api/timetable` | `POST` | Session | Supports `action`: `"override"`, `"bulk_override"`, or `"sync"`. Runs `runConsensusEngine()`. |
| `/api/announcements` | `GET` | Session | Returns all announcements ordered by `createdAt` desc. |
| `/api/suggestions` | `GET` / `POST` | Session | Lists the current user's suggestions or creates a new one (`{ content }`). |
| `/api/weather` | `GET` | Public | Returns Loyola College weather + 8 AM–8 PM hourly forecast from Open-Meteo (1-hour DB cache). |

## Admin Endpoints (`role === 'ADMIN'`)

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/admin/users` | `GET` | Paginated user list (`?page=1&limit=50`). |
| `/api/admin/users/add` | `POST` | Pre-registers an `APPROVED` user by `{ registerNum }`. |
| `/api/admin/users/[id]` | `PATCH` / `DELETE` | Updates `role`, `status`, or `forceLogout: true` (increments `sessionVersion`); deletes user (protects self & `25-UCS-003`). |
| `/api/admin/settings` | `GET` / `POST` | Reads all `Setting` rows or upserts `{ key, value }`. |
| `/api/admin/announcements` | `GET` / `POST` | Lists or creates announcements (`{ title, content, targetRole }`). |
| `/api/admin/announcements/[id]` | `DELETE` | Deletes an announcement by ID. |
| `/api/admin/suggestions` | `GET` | Lists all user suggestions with `user.registerNum`. |
| `/api/admin/suggestions/[id]/reply` | `POST` | Posts `{ adminReply }` and sets `repliedAt`. |
