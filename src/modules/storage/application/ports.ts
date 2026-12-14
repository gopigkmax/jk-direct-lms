/**
 * Storage port — the boundary the rest of the app depends on. Infrastructure
 * (S3 today, anything tomorrow) implements this; use-cases never import the SDK.
 */

export type PresignUploadInput = {
  /** Full object key (built via domain/object-key). */
  key: string
  /** Declared MIME type; the presigned PUT is bound to it. */
  contentType: string
  /** Seconds until the upload URL expires. */
  expiresIn?: number
}

export type PresignedUpload = {
  /** PUT the bytes here with `Content-Type` matching the request. */
  url: string
  key: string
  /** Headers the client MUST send on the PUT for the signature to match. */
  requiredHeaders: Record<string, string>
}

export type ObjectHead = {
  /** Actual stored size in bytes (used to reject oversize uploads). */
  contentLength: number
  contentType: string | null
}

export interface StoragePort {
  /**
   * Mint a short-lived URL the browser PUTs bytes straight to. The signature
   * binds Content-Type only — size is NOT signed (presigned PUT can only pin an
   * exact length, never a range), so callers must validate the declared size
   * before signing and HEAD-verify the actual size after upload.
   */
  presignUpload(input: PresignUploadInput): Promise<PresignedUpload>
  /** Mint a short-lived URL to view/download a private object. */
  presignDownload(key: string, expiresIn?: number): Promise<string>
  /** Read object metadata; null if the object does not exist. */
  headObject(key: string): Promise<ObjectHead | null>
  /** Remove an object (archival-safe: bucket versioning keeps the old version). */
  deleteObject(key: string): Promise<void>
  /** Optional: read an object straight from the store (no URL hop). Only the local dev store has it. */
  readObject?(key: string): Promise<Uint8Array | null>
  /** Optional: write an object straight to the store (no signed URL). Only the local dev store has it. */
  writeObject?(key: string, bytes: Uint8Array, contentType: string): Promise<void>
}
