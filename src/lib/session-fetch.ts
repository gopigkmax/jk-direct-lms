/** Marks the proxy's own "not signed in" answer: the request went no further, so it is safe to send again. */
export const SIGNED_OUT_HEADER = 'x-signed-out'

/**
 * `fetch`, except that an /api request turned away at the door for an expired session is sent once more after
 * `renew` gets a fresh one. Everything else passes straight through.
 */
export function fetchKeepingSession(plain: typeof fetch, origin: string, renew: () => Promise<boolean>): typeof fetch {
  return async (input, init) => {
    const res = await plain(input, init)
    if (res.status !== 401 || !res.headers.has(SIGNED_OUT_HEADER)) return res
    // A Request object's body is used up by the first try.
    if (input instanceof Request || !new URL(String(input), origin).href.startsWith(`${origin}/api/`)) return res
    return (await renew()) ? plain(input, init) : res
  }
}
