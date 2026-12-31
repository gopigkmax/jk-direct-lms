import type { StoragePort, PresignedUpload } from './ports'
import { buildObjectKey } from '../domain/object-key'
import {
  isAllowedContentType,
  kindForContentType,
  maxBytesForContentType,
  type FileKind,
} from '../domain/content-type'

/**
 * The two-step upload every feature uses — the browser sends bytes straight to
 * the bucket, the server only signs and checks:
 *
 *   1. requestUpload  — validate the declared type + size, build the key on the
 *      server, return a presigned PUT. The browser PUTs the file to `url` with
 *      `requiredHeaders`.
 *   2. confirmUpload  — HEAD the object and check the REAL size (a presigned PUT
 *      cannot cap size, so the declared size proves nothing). Oversize objects
 *      are deleted. Only then does the feature save the key on its own record.
 *
 * A feature wires this behind its own guarded route — e.g.
 * `POST /api/invoices/[id]/attachments/presign` with `requirePermission(...)` —
 * and chooses the folder from ids it trusts (never from the request body).
 */

export class UploadValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UploadValidationError'
  }
}

export interface UploadRequest {
  /** Server-chosen namespace, e.g. `invoices/<invoiceId>`. */
  folder: string
  /** The person's original filename (untrusted; slugified). */
  filename: string
  contentType: string
  /** Size the browser says it will send, in bytes. */
  declaredBytes: number
}

export async function requestUpload(
  storage: StoragePort,
  input: UploadRequest,
  randomId: () => string = () => crypto.randomUUID(),
): Promise<PresignedUpload & { kind: FileKind }> {
  if (!isAllowedContentType(input.contentType)) {
    throw new UploadValidationError('That kind of file can’t be uploaded here. Use a photo, a PDF, or a Word (.docx), Excel (.xlsx) or CSV file')
  }
  const max = maxBytesForContentType(input.contentType)!
  if (!Number.isFinite(input.declaredBytes) || input.declaredBytes <= 0) {
    throw new UploadValidationError('The file is empty')
  }
  if (input.declaredBytes > max) {
    throw new UploadValidationError(`That file is too large (limit ${Math.round(max / 1024 / 1024)} MB)`)
  }
  const key = buildObjectKey(input.folder, input.filename, randomId)
  const signed = await storage.presignUpload({ key, contentType: input.contentType })
  return { ...signed, kind: kindForContentType(input.contentType)! }
}

/** Verify an uploaded object really arrived and is within its type's limit. */
export async function confirmUpload(
  storage: StoragePort,
  key: string,
  contentType: string,
): Promise<{ bytes: number }> {
  const head = await storage.headObject(key)
  if (!head) throw new UploadValidationError('The upload didn’t arrive — try again')
  const max = maxBytesForContentType(contentType)
  if (max === null || head.contentLength > max) {
    await storage.deleteObject(key)
    throw new UploadValidationError('That file is too large')
  }
  return { bytes: head.contentLength }
}
