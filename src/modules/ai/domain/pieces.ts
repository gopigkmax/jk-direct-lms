/**
 * One AI call over many things fails as a whole when ONE of them trips the provider (its output limit, or
 * its safety filter on the wording of a law). These read the rest anyway. Pure logic, no I/O of its own.
 */

/**
 * Reads pages in one go; when that fails in a way smaller pieces may not (`canSplit`), reads each half,
 * down to single pages. A page that still fails goes to `fallback` (a way without the AI); if that gives
 * nothing either, it is listed by its number (from 1) and the rest are kept.
 */
export async function readInPieces<P, R>(pages: P[], ask: (pages: P[]) => Promise<R>, canSplit: (err: unknown) => boolean, first = 1, fallback?: (page: number) => R | null): Promise<{ parts: R[]; unread: number[] }> {
  try {
    return { parts: [await ask(pages)], unread: [] }
  } catch (err) {
    if (!canSplit(err)) throw err
    if (pages.length === 1) {
      const part = fallback?.(first) ?? null
      return part === null ? { parts: [], unread: [first] } : { parts: [part], unread: [] }
    }
    const half = Math.ceil(pages.length / 2)
    // One after the other: the groups already run side by side.
    const a = await readInPieces(pages.slice(0, half), ask, canSplit, first, fallback)
    const b = await readInPieces(pages.slice(half), ask, canSplit, first + half, fallback)
    return { parts: [...a.parts, ...b.parts], unread: [...a.unread, ...b.unread] }
  }
}

/**
 * For work that answers item by item (translating, sorting): when a batch is refused (`refused`), each half
 * is asked on its own, down to the single item, which then gets `giveUp`'s answer. `offset` is where the
 * piece starts in the whole list.
 */
export async function askAroundRefusals<T, R>(items: T[], ask: (items: T[], offset: number) => Promise<R[]>, refused: (err: unknown) => boolean, giveUp: (item: T) => R[], offset = 0): Promise<R[]> {
  try {
    return await ask(items, offset)
  } catch (err) {
    if (!refused(err)) throw err
    if (items.length <= 1) return items.flatMap(giveUp)
    const half = Math.ceil(items.length / 2)
    const a = await askAroundRefusals(items.slice(0, half), ask, refused, giveUp, offset)
    const b = await askAroundRefusals(items.slice(half), ask, refused, giveUp, offset + half)
    return [...a, ...b]
  }
}

/** The AI service's per-minute limit was reached (HTTP 429): the same call works a little later. */
export const isRateLimited = (err: unknown): boolean => typeof err === 'object' && err !== null && (err as { status?: unknown }).status === 429

/** Makes a call again after each wait while the service says "too many requests"; anything else is thrown at once. */
export async function waitOutRateLimit<R>(call: () => Promise<R>, waitsMs: readonly number[] = [15_000, 30_000, 60_000, 60_000]): Promise<R> {
  for (const wait of waitsMs) {
    try {
      return await call()
    } catch (err) {
      if (!isRateLimited(err)) throw err
      await new Promise((r) => setTimeout(r, wait))
    }
  }
  return call()
}
