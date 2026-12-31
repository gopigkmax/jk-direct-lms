/**
 * Allow-list of file types the app accepts, and the pure guards over it.
 *
 * The declared MIME type is validated BEFORE an upload URL is minted, so the app
 * never signs an upload for something it won't display or that could be hostile
 * (scripts, HTML, SVG — SVG can carry script). Size caps are checked against the
 * declared size before signing and against the real size after upload (see
 * application/uploads.ts): a presigned PUT cannot enforce a size range itself.
 *
 * Edit this list per app — it is the one place that says what may be uploaded.
 */

export type FileKind = 'image' | 'audio' | 'video' | 'document'

type ContentTypeRule = { kind: FileKind; maxBytes: number }

const MB = 1024 * 1024

/** Declared content-type -> how we classify + size-cap it. */
const ALLOWED: Record<string, ContentTypeRule> = {
  'image/jpeg': { kind: 'image', maxBytes: 25 * MB },
  'image/png': { kind: 'image', maxBytes: 25 * MB },
  'image/webp': { kind: 'image', maxBytes: 25 * MB },
  'image/heic': { kind: 'image', maxBytes: 40 * MB },
  'image/heif': { kind: 'image', maxBytes: 40 * MB },
  'image/avif': { kind: 'image', maxBytes: 25 * MB },
  'image/gif': { kind: 'image', maxBytes: 25 * MB },
  'image/tiff': { kind: 'image', maxBytes: 40 * MB },
  'image/bmp': { kind: 'image', maxBytes: 40 * MB },
  'audio/mpeg': { kind: 'audio', maxBytes: 60 * MB },
  'audio/mp4': { kind: 'audio', maxBytes: 60 * MB },
  'audio/aac': { kind: 'audio', maxBytes: 60 * MB },
  'audio/ogg': { kind: 'audio', maxBytes: 60 * MB },
  'audio/webm': { kind: 'audio', maxBytes: 60 * MB },
  'video/mp4': { kind: 'video', maxBytes: 200 * MB },
  'video/quicktime': { kind: 'video', maxBytes: 200 * MB },
  'application/pdf': { kind: 'document', maxBytes: 30 * MB },
  'text/csv': { kind: 'document', maxBytes: 10 * MB },
  'text/plain': { kind: 'document', maxBytes: 10 * MB },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { kind: 'document', maxBytes: 30 * MB },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { kind: 'document', maxBytes: 30 * MB },
}

const BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  gif: 'image/gif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  bmp: 'image/bmp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  txt: 'text/plain',
}

/**
 * A picked file's type. The name's ending wins: Windows calls a CSV an Excel file, and phones and PCs send Word,
 * HEIC and shared files with no type at all.
 */
export function contentTypeOf(file: { name: string; type: string }): string {
  const ext = file.name.toLowerCase().split('.').pop() ?? ''
  return Object.hasOwn(BY_EXTENSION, ext) ? BY_EXTENSION[ext] : file.type.toLowerCase().split(';')[0].trim()
}

/** For a file picker's `accept`: every photo type (Windows hides HEIC under `image/*`), and PDFs. */
export const ACCEPT_PAGES = 'image/*,.heic,.heif,application/pdf'
/** Anything questions can be read from. */
export const ACCEPT_QUESTIONS = `${ACCEPT_PAGES},.docx,.xlsx,.csv,.txt`

export function isAllowedContentType(contentType: string): boolean {
  return Object.hasOwn(ALLOWED, contentType)
}

export function kindForContentType(contentType: string): FileKind | null {
  return isAllowedContentType(contentType) ? ALLOWED[contentType].kind : null
}

export function maxBytesForContentType(contentType: string): number | null {
  return isAllowedContentType(contentType) ? ALLOWED[contentType].maxBytes : null
}
