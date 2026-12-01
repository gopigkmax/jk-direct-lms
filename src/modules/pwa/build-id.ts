import 'server-only'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Which build of the app this server process is serving.
 *
 * An installed PWA pins whatever it last loaded. Someone opens the app from
 * the home screen, it resumes from memory, and it can keep running a bundle
 * from a week ago: a fix gets asked for, reviewed, merged and deployed, and
 * never reaches the phone it was built for. Nobody notices, because
 * everything looks like it shipped.
 *
 * So the app has to be able to tell that it is out of date. That is a
 * comparison between the build the open page was rendered from and the build
 * the server is on now — which needs one value that changes on every deploy and
 * on nothing else.
 *
 * Read at RUNTIME, deliberately, and never inlined at build time. `next.config`
 * `env:` is evaluated more than once per build, so a value stamped there can
 * differ between the client and server bundles — and a page that disagrees with
 * itself would show "a new version is available" forever.
 *
 * Read from `process.env` directly rather than through `src/env.ts`: these are
 * facts the platform injects about the running container, not configuration
 * anyone sets, and none of them is required — `env.ts` exists to fail boot on a
 * missing setting, which is the opposite of what is wanted here. `||`, not
 * `??`: MetaBuilder blanks variables rather than deleting them, and an empty
 * string must fall through like a missing one.
 */

/**
 * Railway injects the commit into every container of a GitHub-connected
 * service, so in production this is normally the deployed SHA (or the
 * deployment id for `railway up` deploys).
 *
 * Without either (a plain `next start`, another host), Next's own build id —
 * `.next/BUILD_ID`, written once per `next build` — is the next best thing: it
 * changes on every build and is identical in every bundle and process.
 *
 * The last resort is a random id parked on `globalThis`. NOT a module constant:
 * Next evaluates this file once per route BUNDLE, so a plain
 * `const FALLBACK = randomUUID()` gave the page one id and /api/version another,
 * and every page announced "a new version" the moment it loaded.
 */
function nextBuildId(): string | null {
  try {
    return readFileSync(path.join(process.cwd(), '.next', 'BUILD_ID'), 'utf8').trim() || null
  } catch {
    return null
  }
}

const globalForBuild = globalThis as typeof globalThis & { __appBuildFallback?: string }

function resolveBuildId(): string {
  const platform =
    process.env.RAILWAY_GIT_COMMIT_SHA ||
    process.env.RAILWAY_DEPLOYMENT_ID ||
    process.env.VERCEL_GIT_COMMIT_SHA
  if (platform) return platform
  // Local `next dev`: constant, so the banner stays quiet while working on the app.
  if (process.env.NODE_ENV !== 'production') return 'dev'
  return nextBuildId() ?? (globalForBuild.__appBuildFallback ??= `run-${randomUUID()}`)
}

export const BUILD_ID: string = resolveBuildId()
