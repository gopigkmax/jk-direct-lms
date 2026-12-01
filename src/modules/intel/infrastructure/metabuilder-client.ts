import 'server-only'
import { env } from '@/env'
import { signForMetaBuilder } from '../domain/intel-notes'
import type { MetaBuilderAnswer, MetaBuilderPort } from '../application/ports'
import { IntelConflictError, IntelNotFoundError } from '../application/use-cases'

/** Optional subsystem not set up here (no secret or builder id): 503 with a plain message. */
export class IntelNotConfiguredError extends Error {
  override name = 'IntelNotConfiguredError'
}

/**
 * Signed calls to MetaBuilder as this app: HMAC(METABUILDER_NOTIFY_SECRET, ts.path?query.body),
 * the same secret MetaBuilder signs its pushes to this app with. Its refusals come back in
 * its own words (shown to the person); being unreachable is a plain "try again".
 */
export const metabuilder: MetaBuilderPort = {
  async call(method, path, body) {
    const secret = env.METABUILDER_NOTIFY_SECRET
    const builder = env.NEXT_PUBLIC_METABUILDER_BUILDER_ID
    if (!secret || !builder) throw new IntelNotConfiguredError('MetaBuilder is not connected to this app.')
    const url = new URL(`/api/host-intel/${builder}${path}`, env.METABUILDER_API_URL)
    const raw = body === undefined ? '' : JSON.stringify(body)
    const ts = String(Math.floor(Date.now() / 1000))
    let res: Response
    try {
      res = await fetch(url, {
        method,
        body: method === 'POST' ? raw : undefined,
        headers: {
          'Content-Type': 'application/json',
          'X-MetaBuilder-Timestamp': ts,
          'X-MetaBuilder-Signature': signForMetaBuilder(secret, ts, `${url.pathname}${url.search}`, raw),
          'User-Agent': 'ClientApp-Intel/1',
        },
        signal: AbortSignal.timeout(15_000),
        cache: 'no-store',
      })
    } catch {
      throw new IntelNotConfiguredError('MetaBuilder could not be reached. Try again in a moment.')
    }
    const text = await res.text()
    let json: MetaBuilderAnswer | null = null
    try {
      json = text ? (JSON.parse(text) as MetaBuilderAnswer) : null
    } catch {
      json = null
    }
    if (res.ok) return json
    const detail = typeof json?.detail === 'string' ? json.detail : 'MetaBuilder did not accept that.'
    if (res.status === 404) throw new IntelNotFoundError(detail)
    if (res.status === 409 || res.status === 400) throw new IntelConflictError(detail)
    throw new IntelNotConfiguredError('MetaBuilder could not do that right now. Try again in a moment.')
  },
}
