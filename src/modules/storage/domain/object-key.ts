/**
 * Object-key construction for stored media — pure, deterministic, testable.
 *
 * Keys are always generated server-side. We never trust a client-supplied path:
 * the original filename is reduced to a safe slug and prefixed with a random id,
 * so uploads can't collide, escape their folder, or overwrite each other.
 */

/** Thrown when a caller-supplied value can't be turned into a safe key part. */
export class ObjectKeyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ObjectKeyError'
  }
}

const MAX_FILENAME_LEN = 80

/**
 * Reduce an arbitrary filename to a safe `name.ext` slug: lowercased, spaces and
 * unsafe characters collapsed to `-`, path separators stripped, length-capped.
 * Preserves a single trailing extension when present.
 */
export function safeFilename(raw: string): string {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return 'file'

  // Strip any directory components a client may have sent (a/b/c.jpg -> c.jpg).
  const base = trimmed.split(/[\\/]/).pop() ?? 'file'

  const dot = base.lastIndexOf('.')
  const hasExt = dot > 0 && dot < base.length - 1
  const namePart = hasExt ? base.slice(0, dot) : base
  const extPart = hasExt ? base.slice(dot + 1) : ''

  const slug = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')

  const name = slug(namePart).slice(0, MAX_FILENAME_LEN) || 'file'
  const ext = slug(extPart).slice(0, 10)
  return ext ? `${name}.${ext}` : name
}

/**
 * Build a full object key under a namespace folder, e.g.
 * `buildObjectKey('invoices/abc123', 'IMG_2201.HEIC', () => 'uuid')`
 *   -> 'invoices/abc123/uuid-img-2201.heic'
 *
 * @param folder    Caller-controlled namespace (already-trusted ids only).
 * @param filename  Client-supplied original filename (untrusted).
 * @param randomId  Injected id generator (crypto.randomUUID in prod) — injected
 *                  so the function stays pure and unit-testable.
 */
export function buildObjectKey(
  folder: string,
  filename: string,
  randomId: () => string,
): string {
  const cleanFolder = folder
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => p.replace(/[^a-zA-Z0-9._-]+/g, '-'))
    .join('/')
  if (!cleanFolder) throw new ObjectKeyError('folder is required')

  const id = randomId()
  if (!id) throw new ObjectKeyError('randomId returned empty')

  return `${cleanFolder}/${id}-${safeFilename(filename)}`
}
