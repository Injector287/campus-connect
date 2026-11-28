import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

// Resolve ESM directory path for alias configuration.
const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

/**
 * Vitest configuration using jsdom for React component and API route unit tests.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './vitest.setup.js',
    // Mirror the `@/*` path alias defined in jsconfig.json.
    alias: {
      '@': resolve(__dirname, './src')
    }
  }
})
