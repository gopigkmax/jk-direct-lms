import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { requestUpload } from '@/modules/storage/application/uploads'
import { noteFolder } from '@/modules/subjects/application/use-cases'

/** Step 1 of uploading a notes file: sign a PUT straight to the bucket. */
export async function POST(req: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    await requirePermission('subject:manage')
    const { key } = await ctx.params
    const body = (await req.json()) as { filename?: string; contentType?: string; bytes?: number }
    const signed = await requestUpload(getStorage(), { folder: noteFolder(key), filename: body.filename ?? 'notes', contentType: body.contentType ?? '', declaredBytes: body.bytes ?? 0 })
    return NextResponse.json(signed)
  } catch (err) {
    return jsonError(err)
  }
}
