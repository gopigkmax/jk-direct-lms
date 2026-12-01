import { describe, it, expect } from 'vitest'
import type { StoragePort } from './ports'
import { confirmUpload, requestUpload, UploadValidationError } from './uploads'

function fakeStorage(sizes: Record<string, number> = {}) {
  const deleted: string[] = []
  const port: StoragePort = {
    presignUpload: async ({ key, contentType }) => ({
      url: `https://bucket.example/${key}`,
      key,
      requiredHeaders: { 'Content-Type': contentType },
    }),
    presignDownload: async (key) => `https://bucket.example/${key}?get`,
    headObject: async (key) =>
      key in sizes ? { contentLength: sizes[key], contentType: null } : null,
    deleteObject: async (key) => {
      deleted.push(key)
    },
  }
  return { port, deleted }
}

const base = { folder: 'invoices/abc', filename: 'Bill.PDF', contentType: 'application/pdf', declaredBytes: 1000 }

describe('requestUpload', () => {
  it('signs a server-built key for an allowed type', async () => {
    const { port } = fakeStorage()
    const out = await requestUpload(port, base, () => 'id1')
    expect(out.key).toBe('invoices/abc/id1-bill.pdf')
    expect(out.kind).toBe('document')
    expect(out.requiredHeaders['Content-Type']).toBe('application/pdf')
  })

  it('refuses types off the allow-list, including prototype keys', async () => {
    const { port } = fakeStorage()
    for (const contentType of ['text/html', 'image/svg+xml', 'toString', 'constructor']) {
      await expect(requestUpload(port, { ...base, contentType })).rejects.toBeInstanceOf(
        UploadValidationError,
      )
    }
  })

  it('refuses empty and oversize declarations', async () => {
    const { port } = fakeStorage()
    await expect(requestUpload(port, { ...base, declaredBytes: 0 })).rejects.toThrow(/empty/)
    await expect(requestUpload(port, { ...base, declaredBytes: 1e12 })).rejects.toThrow(/too large/)
  })
})

describe('confirmUpload', () => {
  it('accepts an object within its limit', async () => {
    const { port, deleted } = fakeStorage({ k: 500 })
    await expect(confirmUpload(port, 'k', 'application/pdf')).resolves.toEqual({ bytes: 500 })
    expect(deleted).toEqual([])
  })

  it('deletes and refuses an object larger than declared limits allow', async () => {
    const { port, deleted } = fakeStorage({ k: 1e12 })
    await expect(confirmUpload(port, 'k', 'application/pdf')).rejects.toThrow(/too large/)
    expect(deleted).toEqual(['k'])
  })

  it('refuses a missing object', async () => {
    const { port } = fakeStorage()
    await expect(confirmUpload(port, 'nope', 'application/pdf')).rejects.toThrow(/didn’t arrive/)
  })
})
