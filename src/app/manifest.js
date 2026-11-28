/**
 * Next.js Web App Manifest generator (`/manifest.webmanifest`).
 * Configures PWA installability, theme colors, and app icons for Flow.
 */
export default function manifest() {
  return {
    name: 'Flow',
    short_name: 'Flow',
    description: 'A modern, fast wrapper for Loyola College ERP',
    start_url: '/',
    display: 'standalone',
    background_color: '#0f172a',
    theme_color: '#0f172a',
    icons: [
      {
        src: '/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
      }
    ],
  }
}
