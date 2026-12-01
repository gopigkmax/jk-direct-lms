import 'server-only'

/**
 * Control Plane integration (consume side) — OPTIONAL and FAIL-SAFE.
 *
 * Sources editable config from the standalone Control Plane
 * (`@metabuilder.dev/control-plane-sdk`) when `CP_PROJECT_ID` + `CP_API_KEY` are
 * set. If they're unset or the Control Plane is unreachable, every read returns
 * `null` and the caller falls back to in-code defaults. A CP outage can NEVER
 * break the app.
 *
 * The SDK is loaded with a dynamic import so the dependency stays optional — an
 * app that never uses the Control Plane doesn't pay for it. Each call constructs
 * a short-lived client, reads once, and tears it down (no module-level
 * singleton, no lingering poll/SSE timer) — correct for serverless and fine for
 * a long-lived Railway process.
 */

const PROJECT_ID = process.env.CP_PROJECT_ID
const API_KEY = process.env.CP_API_KEY
const BASE_URL = process.env.CONTROL_PLANE_URL

/**
 * The published SDK package — an OPTIONAL, env-gated dependency that is NOT in
 * package.json. Held in a variable so the dynamic import is not statically
 * resolved at build/typecheck time; if the package isn't installed, the import
 * throws at runtime and the fail-safe catch below returns null.
 */
const SDK_SPECIFIER = '@metabuilder.dev/control-plane-sdk'

function isConfigured(): boolean {
  return Boolean(PROJECT_ID && API_KEY)
}

interface CpClient {
  init(): Promise<void>
  getRule(key: string): Promise<unknown>
  destroy(): void
}

/**
 * Read one opaque JSON config blob by key. Returns `null` when the Control Plane
 * is not configured or unreachable. The app keeps ALL interpretation of the blob
 * in its own domain layer — the Control Plane never learns what the blob means.
 */
export async function readConfig<T = unknown>(key: string): Promise<T | null> {
  if (!isConfigured()) return null

  let client: CpClient | undefined
  try {
    const mod = (await import(/* @vite-ignore */ SDK_SPECIFIER)) as {
      ControlPlaneClient: new (opts: {
        projectId: string
        apiKey: string
        baseUrl?: string
      }) => CpClient
    }
    client = new mod.ControlPlaneClient({
      projectId: PROJECT_ID!,
      apiKey: API_KEY!,
      baseUrl: BASE_URL,
    })
    await client.init()
    const value = await client.getRule(key)
    return (value as T) ?? null
  } catch (err) {
    // Fail-safe: log and fall back. Never throw out of a config read.
    console.warn(`[control-plane] read of "${key}" failed; using defaults.`, err)
    return null
  } finally {
    client?.destroy()
  }
}
