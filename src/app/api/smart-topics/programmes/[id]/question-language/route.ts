import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { aiQuestionAi } from '@/modules/mentorship/infrastructure/ai-translator'
import { approveAllQuestions, listReviewQuestions, prepareQuestions, removeBankQuestion, reviewQuestion, type QuestionScope, type ReviewInput } from '@/modules/mentorship/application/question-language'
import { MentorshipValidationError } from '@/modules/mentorship/domain/programme'

// A batch is translated and then checked: two model calls.
export const maxDuration = 300

/** Which questions: the bank's fresh uploads, one exam, or one day's quick check. */
function scopeOf(kind: unknown, ref: unknown): QuestionScope {
  if (kind === 'bank') return { kind }
  if (kind === 'exam' && typeof ref === 'string' && ref) return { kind, examId: ref }
  if (kind === 'day' && Number.isInteger(Number(ref))) return { kind, dayNumber: Number(ref) }
  throw new MentorshipValidationError('which questions?')
}

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    await requirePermission('smart-topic:manage')
    const { id } = await ctx.params
    const q = new URL(req.url).searchParams
    return NextResponse.json({ items: await listReviewQuestions(programmeRepository, id, scopeOf(q.get('kind'), q.get('ref'))) })
  } catch (err) {
    return jsonError(err)
  }
}

/** Translate the next batch (`prepare`), or approve everything that is ready (`approve-all`). */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id } = await ctx.params
    const body = (await req.json()) as { kind?: string; ref?: string | number; action?: string }
    const scope = scopeOf(body.kind, body.ref)
    if (body.action === 'prepare') return NextResponse.json(await prepareQuestions(programmeRepository, aiQuestionAi, id, scope, session.user?.id ?? null))
    if (body.action !== 'approve-all') throw new MentorshipValidationError('unknown action')
    const out = await approveAllQuestions(programmeRepository, id, scope)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'smart_topic.questions_approved', subjectKind: 'programme', subjectId: id, summary: `Approved ${out.approved} ${scope.kind} questions in English and Malayalam` })
    return NextResponse.json(out)
  } catch (err) {
    return jsonError(err)
  }
}

/** Correct one question, and approve it if asked. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id } = await ctx.params
    const { kind, ref, id: questionId, ...input } = (await req.json()) as ReviewInput & { kind?: string; ref?: string | number; id?: string }
    const scope = scopeOf(kind, ref)
    const item = await reviewQuestion(programmeRepository, id, scope, questionId ?? '', input)
    if (input.approve) await recordActivity(activityRepository, { ...actorIds(session), action: 'smart_topic.question_approved', subjectKind: 'programme', subjectId: id, summary: `Approved a ${scope.kind} question` })
    return NextResponse.json({ item })
  } catch (err) {
    return jsonError(err)
  }
}

/** Throw away a bank upload that is still waiting. */
export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id } = await ctx.params
    const questionId = new URL(req.url).searchParams.get('question') ?? ''
    await removeBankQuestion(programmeRepository, id, questionId)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'smart_topic.question_removed', subjectKind: 'programme', subjectId: id, summary: 'Removed an uploaded bank question' })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return jsonError(err)
  }
}
