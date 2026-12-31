import { describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'

vi.mock('server-only', () => ({}))
vi.mock('@/modules/storage/application/storage', () => ({ getStorage: () => ({}) }))

import { countPages, renderPage } from './notes-files'

const photo = () => sharp({ create: { width: 400, height: 560, channels: 3, background: '#fff' } })

async function pdf(pages: number, options = '') {
  const m = await import('mupdf')
  const doc = new m.PDFDocument()
  for (let i = 0; i < pages; i++) doc.insertPage(-1, doc.addPage([0, 0, 300, 400], 0, doc.newDictionary(), 'BT ET'))
  return new Uint8Array(doc.saveToBuffer(options).asUint8Array())
}

describe('countPages', () => {
  it.each([
    ['image/jpeg', 'a.JPG', () => photo().jpeg().toBuffer()],
    ['image/png', 'a.png', () => photo().png().toBuffer()],
    ['image/webp', 'a.webp', () => photo().webp().toBuffer()],
    ['image/gif', 'a.gif', () => photo().gif().toBuffer()],
    ['image/tiff', 'a.tiff', () => photo().tiff().toBuffer()],
    ['image/avif', 'a.avif', () => photo().avif({ effort: 0 }).toBuffer()],
  ])('opens a %s photo as one page', async (type, name, make) => {
    const bytes = new Uint8Array(await make())
    expect(await countPages(bytes, type, name)).toBe(1)
    expect((await sharp(await renderPage(bytes, type, name, 0) as Buffer).metadata()).format).toBe('jpeg')
  })

  it('counts the pages of a PDF', async () => {
    expect(await countPages(await pdf(3), 'application/pdf', 'a.pdf')).toBe(3)
  })

  it('refuses a photo that is not one, or that arrived cut short', async () => {
    await expect(countPages(new TextEncoder().encode('not a picture'), 'image/jpeg', 'a.jpg')).rejects.toThrow(/could not be opened/)
    const noisy = await sharp({ create: { width: 800, height: 800, channels: 3, background: '#fff', noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).jpeg().toBuffer()
    await expect(countPages(new Uint8Array(noisy.subarray(0, noisy.length / 2)), 'image/jpeg', 'a.jpg')).rejects.toThrow(/could not be opened/)
  })

  it('refuses a PDF that is damaged or has a password, and says which', async () => {
    await expect(countPages(new TextEncoder().encode('not a pdf'), 'application/pdf', 'a.pdf')).rejects.toThrow(/could not be opened/)
    await expect(countPages(await pdf(1, 'encrypt=aes-256,user-password=x,owner-password=y'), 'application/pdf', 'a.pdf')).rejects.toThrow(/password/)
  })
})
