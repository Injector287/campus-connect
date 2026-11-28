# Frontend & Components Guide

## App Router Layout Hierarchy

- **`src/app/layout.js`**: Root HTML shell, loads `globals.css`, PWA metadata (`manifest.js`), and viewport config.
- **`src/app/page.js`**: Login page (`/`). Supports "Stay logged in" via `localStorage.erp_sessions` and handles `?error=401` session resets.
- **`src/app/dashboard/layout.js`**: Server Component that reads `User.mobileNav` from Prisma and passes `initialMobileNav` to `ClientLayout.js`.
- **`src/app/dashboard/ClientLayout.js`**: Client shell with:
  - Fixed desktop sidebar with animated active-link indicator.
  - Mobile bottom navigation bar (3–4 customizable slots) + drag-and-drop customization modal (`@dnd-kit/sortable` + `SortableNavItem`).
  - Persistent `Calendar` instance (`dynamic(() => import('@/components/Calendar'))`) kept mounted across dashboard route changes for instant tab switching.
- **`src/app/admin/layout.js` & `AdminShell.js`**: Admin console shell that verifies `profile.role === 'ADMIN'` and redirects non-admins to `/dashboard`.

## Key Shared Components (`src/components/`)

| Component | Purpose |
| :--- | :--- |
| `Calendar.js` | Monthly academic calendar from `calendar.json` + interactive 6-day-order x 5-period timetable with inline/bulk editing and subject aliases. |
| `CurrentPeriod.js` | Live 1-second clock banner showing the active period or break based on today's `day_order` and Shift I/II timings. |
| `DashboardReminders.js` | Exports `useReminders()` and a portal banner highlighting urgent fee dues (<= 3 days) and library books due soon/overdue (<= 2 days). |
| `SortableNavItem.js` | Drag-and-drop row item used in the mobile bottom-nav editor. |
| `SkeletonPage.js` | Standard loading skeleton for dashboard and admin pages. |

## Client Utilities & Hooks

- **`useTabState(key, defaultValue)`** (`src/hooks/useTabState.js`): Syncs active tab state with `?tab=` or `?view=` via `window.history.replaceState` without triggering Next.js server re-renders.
- **`fetcher(url)`** (`src/utils/fetcher.js`): SWR fetcher that intercepts `401` responses and attempts automatic silent re-login using `localStorage.erp_sessions`.
- **`fetchWithCache(url)` / `clearCache()`** (`src/utils/fetchWithCache.js`): Optional `sessionStorage` (`erp_cache_*`) wrapper cleared on logout.
- **`attendanceTracker.js`**: `getSemesterAttendanceWindow()` and `computeOverallProjection()` power the "What-If" attendance projection calculator in `src/app/dashboard/attendance/page.js`.
- **`dueDateHelper.js`**: `resolveDueDate()` cross-references `calendar.json` to find the actual "last date without fine" for exam and semester fees.

## Styling (`src/app/globals.css`)
Uses CSS custom properties (`--background`, `--primary`, `--glass-bg`, `--glass-border`, `--radius-lg`, etc.) with a dark slate-to-indigo gradient and `.glass-panel` / `.text-gradient` utility classes.
