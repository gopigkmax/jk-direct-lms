import 'server-only'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { ObjectHead, PresignUploadInput, PresignedUpload, StoragePort } from '../application/ports'

/**
 * DEVELOPMENT ONLY storage: files go to `.local-storage/` on this machine instead of a
 * bucket, so uploads work before S3 credentials exist. `getStorage()` falls back to this
 * only when the S3 settings are missing AND the app is not running in production.
 *
 * It speaks the same port as S3: the "presigned" URLs point at /api/local-storage/…, a
 * signed-in-only route that reads and writes here. Types are stored beside each file so a
 * HEAD works. Keys come from the server (object-key.ts); this still refuses any path that
 * would leave the folder.
 */
const ROOT = path.resolve(process.cwd(), '.local-storage')

function resolveKey(key: string): string {
  const full = path.resolve(ROOT, key)
  if (!full.startsWith(ROOT + path.sep)) throw new Error('bad storage key')
  return full
}

export const LOCAL_STORAGE_ROUTE = '/api/local-storage/'

export class LocalStorage implements StoragePort {
  async presignUpload(input: PresignUploadInput): Promise<PresignedUpload> {
    resolveKey(input.key)
    return {
      url: LOCAL_STORAGE_ROUTE + input.key.split('/').map(encodeURIComponent).join('/'),
      key: input.key,
      requiredHeaders: { 'Content-Type': input.contentType },
    }
  }

  async presignDownload(key: string): Promise<string> {
    resolveKey(key)
    return LOCAL_STORAGE_ROUTE + key.split('/').map(encodeURIComponent).join('/')
  }

  async headObject(key: string): Promise<ObjectHead | null> {
    try {
      const s = await stat(resolveKey(key))
      const type = await readFile(resolveKey(key) + '.type', 'utf8').catch(() => null)
      return { contentLength: s.size, contentType: type }
    } catch {
      return null
    }
  }

  async deleteObject(key: string): Promise<void> {
    await rm(resolveKey(key), { force: true })
    await rm(resolveKey(key) + '.type', { force: true })
  }

  /** Server-side read (no URL hop), used when pages are rendered or notes are read. */
  async readObject(key: string): Promise<Uint8Array | null> {
    try {
      return new Uint8Array(await readFile(resolveKey(key)))
    } catch {
      return null
    }
  }

  async writeObject(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    const file = resolveKey(key)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, bytes)
    await writeFile(file + '.type', contentType)
  }

  async contentTypeOf(key: string): Promise<string> {
    return readFile(resolveKey(key) + '.type', 'utf8').catch(() => 'application/octet-stream')
  }
}
