import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  resolve: {
    alias: {
      // Mirror the tsconfig "@/*" → "src/*" path alias for test resolution.
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // `server-only` throws outside an RSC bundle; stub it so tests can import
      // server modules. The Next build still resolves the real package and keeps
      // the guard.
      'server-only': fileURLToPath(new URL('./src/test/empty-module.ts', import.meta.url)),
    },
  },
  test: {
    // Pure-domain unit tests run everywhere. Integration tests that touch a real
    // Postgres are named `*.integration.test.ts` and skip themselves unless
    // RUN_DB_TESTS=1 is set (see the guard inside those files and the CI job).
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    environment: 'node',
  },
})
