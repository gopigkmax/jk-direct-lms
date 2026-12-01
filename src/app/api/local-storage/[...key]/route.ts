import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { LocalStorage } from '@/modules/storage/infrastructure/local-storage'
import { isAllowedContentType, maxBytesForContentType } from '@/modules/storage/domain/content-type'

/**
 * DEVELOPMENT ONLY: the stand-in for a bucket's presigned URLs when no S3 settings exist.
 * Answers 404 unless the app is using the local store (so it does nothing in production).
 * Signed-in people only; keys are built by the server, never by the client.
 */
function localStore(): LocalStorage | null {
  const storage = getStorage()
  return storage instanceof LocalStorage ? storage : null
}

const keyOf = (parts: string[]) => parts.map(decodeURIComponent).join('/')

export async function PUT(req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  try {
    await requirePermission('smart-topic:view')
    const store = localStore()
    if (!store) return NextResponse.json({ error: 'not found' }, { status: 404 })
    const { key } = await ctx.params
    const contentType = (req.headers.get('content-type') ?? '').split(';')[0].trim()
    if (!isAllowedContentType(contentType)) return NextResponse.json({ error: 'That kind of file can’t be uploaded here' }, { status: 400 })
    const bytes = new Uint8Array(await req.arrayBuffer())
    if (bytes.length === 0 || bytes.length > (maxBytesForContentType(contentType) ?? 0)) {
      return NextResponse.json({ error: 'That file is empty or too large' }, { status: 400 })
    }
    await store.writeObject(keyOf(key), bytes, contentType)
    return new NextResponse(null, { status: 200 })
  } catch (err) {
    return jsonError(err)
  }
}

export async function GET(_req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  try {
    await requirePermission('smart-topic:manage') // only the director's original-file link uses this
    const store = localStore()
    if (!store) return NextResponse.json({ error: 'not found' }, { status: 404 })
    const { key } = await ctx.params
    const bytes = await store.readObject(keyOf(key))
    if (!bytes) return NextResponse.json({ error: 'not found' }, { status: 404 })
    return new NextResponse(new Uint8Array(bytes), { headers: { 'content-type': await store.contentTypeOf(keyOf(key)) } })
  } catch (err) {
    return jsonError(err)
  }
}
