import 'server-only'
import { env } from '@/env'
import type { StoragePort } from './ports'
import { S3Storage } from '../infrastructure/s3-storage'
import { LocalStorage } from '../infrastructure/local-storage'

/**
 * Storage access point. File storage is OPTIONAL infrastructure: the four
 * required S3_* vars go together, and when any is missing the app still boots —
 * `storageConfigured()` is false and any storage call throws
 * `StorageNotConfiguredError`, which `jsonError` answers with a 503.
 *
 * Any S3-compatible bucket works: AWS S3 (leave S3_ENDPOINT blank), Cloudflare
 * R2, Railway buckets, MinIO (set S3_ENDPOINT). Keep the bucket PRIVATE — every
 * read is a short-lived presigned GET behind an authenticated route.
 *
 * The client is memoized on `globalThis` (same reasoning as the Prisma client)
 * so dev hot-reload and the single Railway process don't leak clients.
 */
const globalForStorage = globalThis as unknown as { appStorage?: StoragePort }

function readConfig() {
  const { S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_ENDPOINT } = env
  if (!S3_REGION || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) return null
  return {
    region: S3_REGION,
    bucket: S3_BUCKET,
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
    endpoint: S3_ENDPOINT,
  }
}

/** True when all required storage env vars are present. */
export function storageConfigured(): boolean {
  return readConfig() !== null
}

/** Thrown when a storage operation is attempted without configuration (→ 503). */
export class StorageNotConfiguredError extends Error {
  constructor() {
    super('File storage is not configured (S3_* env vars missing).')
    this.name = 'StorageNotConfiguredError'
  }
}

/**
 * Get the storage adapter. Throws `StorageNotConfiguredError` if env is absent —
 * guard with `storageConfigured()` (or let `jsonError` turn it into a 503).
 */
export function getStorage(): StoragePort {
  if (globalForStorage.appStorage) return globalForStorage.appStorage
  const config = readConfig()
  if (!config) {
    // No bucket yet: on a developer machine, keep files on disk so uploads still work. Never in production.
    if (process.env.NODE_ENV === 'production') throw new StorageNotConfiguredError()
    globalForStorage.appStorage = new LocalStorage()
    return globalForStorage.appStorage
  }
  const storage = new S3Storage(config)
  globalForStorage.appStorage = storage
  return storage
}
