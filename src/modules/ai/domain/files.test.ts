import { describe, it, expect } from 'vitest'
import { AiFileValidationError, fileInputKind, normalizeFileType } from './files'

const bytes = new Uint8Array([1, 2, 3])

describe('normalizeFileType', () => {
  it('keeps a specific declared type', () => {
    expect(normalizeFileType('image/PNG; charset=binary', 'x.jpg')).toBe('image/png')
  })
  it('falls back to the extension for a generic type', () => {
    expect(normalizeFileType('application/octet-stream', 'Scan.PDF')).toBe('application/pdf')
    expect(normalizeFileType('', 'photo.jpeg')).toBe('image/jpeg')
  })
  it('does not treat prototype keys as extensions', () => {
    expect(normalizeFileType('', 'x.constructor')).toBe('')
  })
})

describe('fileInputKind', () => {
  it('classifies images and PDFs', () => {
    expect(fileInputKind({ bytes, contentType: 'image/webp', fileName: 'a' })).toBe('image')
    expect(fileInputKind({ bytes, contentType: 'application/pdf', fileName: 'a' })).toBe('pdf')
  })
  it('refuses empty, oversize and unreadable files', () => {
    const bad = [
      { bytes: new Uint8Array(), contentType: 'image/png', fileName: 'a' },
      { bytes: new Uint8Array(26 * 1024 * 1024), contentType: 'image/png', fileName: 'a' },
      { bytes, contentType: 'text/html', fileName: 'a.html' },
    ]
    for (const f of bad) expect(() => fileInputKind(f)).toThrow(AiFileValidationError)
  })
})
