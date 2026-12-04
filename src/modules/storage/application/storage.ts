import 'server-only'
import { env } from '@/env'
import { azureCredential } from '@/lib/azure'
import type { StoragePort } from './ports'
import { isContainerName, parseConnectionString, pickStorageProvider } from '../domain/provider'
import { S3Storage } from '../infrastructure/s3-storage'
import { AzureBlobStorage } from '../infrastructure/azure-blob-storage'
import { LocalStorage } from '../infrastructure/local-storage'

/**
 * Storage access point. File storage is OPTIONAL infrastructure, and one of:
 *
 *   - Azure Blob Storage — AZURE_STORAGE_ACCOUNT or AZURE_STORAGE_CONNECTION_STRING
 *     (+ AZURE_STORAGE_CONTAINER). With the connection string it signs in with
 *     the account key in it (as Hosteloop/Fynday do); with only the account name,
 *     with Microsoft Entra ID (no key). See docs/azure-setup.md.
 *   - any S3-compatible bucket — the four required S3_* vars together: AWS S3
 *     (leave S3_ENDPOINT blank), Cloudflare R2, Railway buckets, MinIO.
 *
 * Azure wins when both are set (domain/provider.ts). With neither, the app still
 * boots: `storageConfigured()` is false and any storage call throws
 * `StorageNotConfiguredError`, which `jsonError` answers with a 503 — except on a
 * developer machine, where files go to disk. Keep the bucket/container PRIVATE:
 * every read is a short-lived signed link behind an authenticated route.
 *
 * The adapter is memoized on `globalThis` (same reasoning as the Prisma client)
 * so dev hot-reload and the single Railway process don't leak clients.
 */
const globalForStorage = globalThis as unknown as { appStorage?: StoragePort }

function s3Config() {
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

/** The account name + key, when storage signs in with a connection string. */
const keyed = () => parseConnectionString(env.AZURE_STORAGE_CONNECTION_STRING)

/** The storage account in use: from the connection string, else AZURE_STORAGE_ACCOUNT. */
const azureAccount = (): string | undefined => keyed()?.accountName || env.AZURE_STORAGE_ACCOUNT || (env.AZURE_STORAGE_CONNECTION_STRING ? '(unreadable)' : undefined)

function provider() {
  return pickStorageProvider({
    azureAccount: azureAccount(),
    s3Complete: s3Config() !== null,
    production: process.env.NODE_ENV === 'production',
  })
}

/** True when a real file store (Azure or S3) is configured. */
export function storageConfigured(): boolean {
  const p = provider()
  return p === 'azure' || p === 's3'
}

/** Thrown when a storage operation is attempted without configuration (→ 503). */
export class StorageNotConfiguredError extends Error {
  constructor() {
    super('File storage is not configured (set AZURE_STORAGE_ACCOUNT or the S3_* env vars).')
    this.name = 'StorageNotConfiguredError'
  }
}

/**
 * Get the storage adapter. Throws `StorageNotConfiguredError` if no store is
 * configured in production — guard with `storageConfigured()` (or let `jsonError`
 * turn it into a 503).
 */
export function getStorage(): StoragePort {
  if (globalForStorage.appStorage) return globalForStorage.appStorage
  const storage = build()
  globalForStorage.appStorage = storage
  return storage
}

function build(): StoragePort {
  switch (provider()) {
    case 'azure': {
      const key = keyed()
      if (env.AZURE_STORAGE_CONNECTION_STRING && !key) {
        throw new Error('AZURE_STORAGE_CONNECTION_STRING has no AccountName/AccountKey: copy it whole from the Portal (Access keys).')
      }
      if (!isContainerName(env.AZURE_STORAGE_CONTAINER)) {
        throw new Error(`AZURE_STORAGE_CONTAINER "${env.AZURE_STORAGE_CONTAINER}" is not a valid container name (3–63 lowercase letters, digits, single hyphens).`)
      }
      return new AzureBlobStorage({
        account: azureAccount()!,
        container: env.AZURE_STORAGE_CONTAINER,
        credential: key ? { accountKey: key.accountKey } : azureCredential(),
      })
    }
    case 's3':
      return new S3Storage(s3Config()!)
    case 'local':
      // No store yet: on a developer machine, keep files on disk so uploads still work. Never in production.
      return new LocalStorage()
    case 'none':
      throw new StorageNotConfiguredError()
  }
}
