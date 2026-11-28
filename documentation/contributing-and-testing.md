# Contributing, Testing & Improvement Ideas

## How to Add a New ERP Section

1. **Add a Parser** in `src/utils/parsers.js`: Write a pure Cheerio function `parseMySection(html)` that extracts structured JSON from the ERP `.jsp` HTML.
2. **Add a Sync Function** in `src/lib/syncEngine.js`: Follow the pattern of `syncGrades` / `syncLibrary` to fetch the `.jsp` page with `loginToERP`, parse it, and update `User.<section>Cache` + `User.lastSync<Section>` (add columns to `prisma/schema.prisma` if needed).
3. **Create an API Route** in `src/app/api/<section>/route.js`:
   - Call `hasValidWhitelistedSession(request)`.
   - Use `getCacheStatus(user?.lastSync<Section>, force)`.
   - Schedule background syncs with `after()` after optimistically updating the `lastSync*` timestamp.
4. **Build the UI Page** in `src/app/dashboard/<section>/page.js`:
   - Fetch data with `useSWR('/api/<section>', fetcher)`.
   - Handle `401` redirects and show `<SkeletonPage />` while loading.
   - Add the route to `ClientLayout.js` navigation items.

## Testing & Linting

- **Unit Tests**: Uses **Vitest** (`vitest.config.mjs`) with `jsdom` and `@testing-library/jest-dom`.
  - Existing tests: `src/utils/validation.test.js` and `src/app/api/login/route.test.js`.
  - Run all tests:
    ```bash
    npx vitest run
    ```
- **Linting**: Uses ESLint 9 (`eslint.config.mjs`) extending `eslint-config-next/core-web-vitals`.
  - Run linter:
    ```bash
    npm run lint
    ```

## Recommended Improvements for Future Contributors

1. **Parser Unit Tests**: Add HTML fixture tests in `src/utils/parsers.test.js` so upstream ERP table changes are caught immediately.
2. **Role-Filtered Announcements**: `src/app/api/announcements/route.js` currently returns all announcements; filter by `targetRole` (`ALL` or matching `user.role`) on the server.
3. **Admin Settings & Proxy Cleanup**: `src/app/admin/` has empty placeholder directories (`analytics`, `cache`, `notices`, `proxy`) that can either be implemented or removed.
4. **Dynamic Academic Calendar**: Currently `calendar.json` is static for 2026–2027; consider storing or updating calendar events via an admin upload endpoint.
5. **Credential Security**: Ensure `ERP_ENCRYPTION_KEY` is always set in production and never rely on the dev fallback in `src/utils/crypto.js`.
