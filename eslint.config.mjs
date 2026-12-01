import next from 'eslint-config-next'
import nextTypescript from 'eslint-config-next/typescript'
import accessGuards from './eslint-rules/access-guards.mjs'

// Next 16 ships native flat-config arrays. The default export is core-web-vitals
// + React rules; the /typescript export adds @typescript-eslint rules
// (no-unused-vars, no-explicit-any, …). Compose both for a strict baseline.
const eslintConfig = [
  ...next,
  ...nextTypescript,
  {
    ignores: ['src/generated/**', '.next/**', 'node_modules/**'],
  },

  // ── RBAC contract rules (birth-state; see eslint-rules/access-guards.mjs) ────
  // no-hardcoded-role runs everywhere: authorizing off a session role string is
  // wrong anywhere in the app.
  {
    plugins: { 'access-guards': accessGuards },
    rules: {
      'access-guards/no-hardcoded-role': 'error',
    },
  },
  // require-route-guard runs ONLY on API route handlers — every exported handler
  // must call a guard, or the file opts out via a `@public-route` comment.
  {
    files: ['src/app/api/**/route.{ts,tsx,js,jsx}'],
    rules: {
      'access-guards/require-route-guard': 'error',
    },
  },
  // require-action-guard runs across the app tree, since an inline `'use server'`
  // action can live in any component file. The rule decides what counts as an
  // action (a 'use server' directive on the module or the function), so the glob
  // is deliberately wide — narrowing it would miss the ad-hoc inline action
  // nobody reviews.
  {
    files: ['src/app/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}', 'src/modules/**/*.{ts,tsx}'],
    rules: {
      'access-guards/require-action-guard': 'error',
    },
  },
]

export default eslintConfig
