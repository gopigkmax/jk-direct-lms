/**
 * Files a model can read directly — pure rules, no I/O.
 *
 * The model reads the file itself: a PDF is sent whole (the provider renders
 * each page, so scans and handwriting work) and an image is sent as an image.
 * No OCR library, no PDF text layer needed.
 */

export interface LlmFile {
  bytes: Uint8Array
  contentType: string
  fileName: string
  /** 'original' keeps an image at full size, for small print (Malayalam). Default: scaled down. */
  detail?: 'original'
}

export class AiFileValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AiFileValidationError'
  }
}

/** Provider request limit, with headroom for base64 overhead. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024

const EXT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
}

/**
 * The type to send. Trusts the file extension only when the browser sent a
 * generic type — phones often upload photos as application/octet-stream.
 */
export function normalizeFileType(contentType: string, fileName: string): string {
  const declared = contentType.toLowerCase().split(';')[0].trim()
  if (declared && declared !== 'application/octet-stream') return declared
  const ext = fileName.toLowerCase().split('.').pop() ?? ''
  return Object.hasOwn(EXT_TYPES, ext) ? EXT_TYPES[ext] : declared
}

export type FileInputKind = 'image' | 'pdf'

/** Which kind of model input this file becomes; throws if the model can't read it. */
export function fileInputKind(file: LlmFile): FileInputKind {
  if (file.bytes.length === 0) throw new AiFileValidationError('The file is empty')
  if (file.bytes.length > MAX_FILE_BYTES) {
    throw new AiFileValidationError('That file is too large to read (limit 25 MB)')
  }
  const type = normalizeFileType(file.contentType, file.fileName)
  if (type.startsWith('image/')) return 'image'
  if (type === 'application/pdf') return 'pdf'
  throw new AiFileValidationError('Only PDFs and images can be read — upload one of those')
}
