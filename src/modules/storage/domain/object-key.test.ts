import { describe, it, expect } from 'vitest'
import { safeFilename, buildObjectKey, ObjectKeyError } from './object-key'

describe('safeFilename', () => {
  it('lowercases and slugifies name + extension', () => {
    expect(safeFilename('IMG_2201.HEIC')).toBe('img-2201.heic')
  })

  it('strips directory components a client may inject', () => {
    expect(safeFilename('../../etc/passwd')).toBe('passwd')
    expect(safeFilename('a/b/c.jpg')).toBe('c.jpg')
    expect(safeFilename('C:\\secret\\notes.pdf')).toBe('notes.pdf')
  })

  it('handles missing/empty names', () => {
    expect(safeFilename('')).toBe('file')
    expect(safeFilename('   ')).toBe('file')
    expect(safeFilename('.hidden')).toBe('hidden')
  })

  it('collapses unsafe characters and trims dashes', () => {
    expect(safeFilename('  My Site Photo!!.png ')).toBe('my-site-photo.png')
  })

  it('keeps only the final extension', () => {
    expect(safeFilename('archive.tar.gz')).toBe('archive-tar.gz')
  })
})

describe('buildObjectKey', () => {
  const id = () => 'fixed-id'

  it('composes folder + random id + safe filename', () => {
    expect(buildObjectKey('invoices/abc', 'IMG.JPG', id)).toBe(
      'invoices/abc/fixed-id-img.jpg',
    )
  })

  it('sanitizes folder segments and drops empties', () => {
    expect(buildObjectKey('invoices//a b', 'x.png', id)).toBe(
      'invoices/a-b/fixed-id-x.png',
    )
  })

  it('rejects an empty folder', () => {
    expect(() => buildObjectKey('', 'x.png', id)).toThrow(ObjectKeyError)
    expect(() => buildObjectKey('///', 'x.png', id)).toThrow(ObjectKeyError)
  })

  it('rejects an empty random id', () => {
    expect(() => buildObjectKey('f', 'x.png', () => '')).toThrow(ObjectKeyError)
  })

  it('produces distinct keys across calls via the id generator', () => {
    let n = 0
    const seq = () => `id${n++}`
    const a = buildObjectKey('f', 'x.png', seq)
    const b = buildObjectKey('f', 'x.png', seq)
    expect(a).not.toBe(b)
  })
})
