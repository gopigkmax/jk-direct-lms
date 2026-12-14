import { NextResponse } from 'next/server'
import { actorIds, requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { ExamPaperValidationError, paperFolder } from '@/modules/exam-papers/domain/exam-papers'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { attachKeyFile, attachPaperFile, paperFileKey } from '@/modules/exam-papers/application/use-cases'

/** Open the paper's file: a short-lived link straight to the bucket. Students get published papers only. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('exam-paper:view')
    const { id } = await ctx.params
    const key = await paperFileKey(examPaperRepository, id, sessionCan(session, 'exam-paper:manage'))
    // The local dev store hands back a relative URL; a bucket hands back an absolute one.
    return NextResponse.redirect(new URL(await getStorage().presignDownload(key), req.url))
  } catch (err) {
    return jsonError(err)
  }
}

/** Step 2 of an upload: the file arrived; check its real size and keep it on the paper. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('exam-paper:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string; kind?: string }
    if (!body.key || !body.key.startsWith(paperFolder(id) + '/')) throw new ExamPaperValidationError('that upload does not belong here')
    const contentType = body.contentType ?? ''
    const { bytes } = await confirmUpload(getStorage(), body.key, contentType)
    // PSC's Final Answer Key: kept beside the paper, read for the answers (never shown to students).
    if (body.kind === 'key') {
      if (contentType !== 'application/pdf') throw new ExamPaperValidationError('the answer key must be PSC’s PDF')
      const paper = await attachKeyFile(examPaperRepository, id, { keyStorageKey: body.key, keyFilename: body.filename ?? 'final-key.pdf' })
      await recordActivity(activityRepository, { ...actorIds(session), action: 'exam_paper.key_uploaded', subjectKind: 'exam_paper', subjectId: id, summary: `Uploaded the answer key for paper “${paper.title}”` })
      return NextResponse.json({ ok: true }, { status: 201 })
    }
    const paper = await attachPaperFile(examPaperRepository, id, { storageKey: body.key, filename: body.filename ?? 'paper', contentType, bytes })
    await recordActivity(activityRepository, { ...actorIds(session), action: 'exam_paper.file_uploaded', subjectKind: 'exam_paper', subjectId: id, summary: `Uploaded the file for paper “${paper.title}”` })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
