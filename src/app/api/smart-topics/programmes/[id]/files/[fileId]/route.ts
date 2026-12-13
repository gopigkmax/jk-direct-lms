import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { removeTeacherFile, setTeacherFileLanguage } from '@/modules/mentorship/application/use-cases'

/** Take one of the teacher's notes files off a day (a wrong upload). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; fileId: string }> }) {
  try {
    await requirePermission('smart-topic:manage')
    const { id, fileId } = await ctx.params
    const result = await removeTeacherFile(programmeRepository, id, fileId, (key) => getStorage().deleteObject(key))
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    return jsonError(err)
  }
}

/** Refile a notes file as English or Malayalam. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; fileId: string }> }) {
  try {
    await requirePermission('smart-topic:manage')
    const { id, fileId } = await ctx.params
    const body = (await req.json().catch(() => ({}))) as { language?: unknown }
    await setTeacherFileLanguage(programmeRepository, id, fileId, body.language)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
