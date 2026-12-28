import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { requestUpload } from '@/modules/storage/application/uploads'
import { ADVANCED_UPLOAD_FOLDER } from '@/modules/advanced-topics/application/advanced-topics'

/** Step 1 of uploading a question file: sign a PUT straight to the bucket. */
export async function POST(req: Request) {
  try {
    await requirePermission('advanced-topic:manage')
    const body = (await req.json()) as { filename?: string; contentType?: string; bytes?: number }
    const signed = await requestUpload(getStorage(), { folder: ADVANCED_UPLOAD_FOLDER, filename: body.filename ?? 'file', contentType: body.contentType ?? '', declaredBytes: body.bytes ?? 0 })
    return NextResponse.json(signed)
  } catch (err) {
    return jsonError(err)
  }
}
