import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { requestUpload } from '@/modules/storage/application/uploads'
import { CRASH_UPLOAD_FOLDER } from '@/modules/crash-course/application/crash-course'

/** Step 1 of uploading a question file: sign a PUT straight to the bucket. */
export async function POST(req: Request) {
  try {
    await requirePermission('task:manage')
    const body = (await req.json()) as { filename?: string; contentType?: string; bytes?: number }
    const signed = await requestUpload(getStorage(), { folder: CRASH_UPLOAD_FOLDER, filename: body.filename ?? 'file', contentType: body.contentType ?? '', declaredBytes: body.bytes ?? 0 })
    return NextResponse.json(signed)
  } catch (err) {
    return jsonError(err)
  }
}
