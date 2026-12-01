import { NextResponse } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { aiQuizGenerator, loadNoteFile } from '@/modules/subjects/infrastructure/ai-quiz-generator'
import { generateQuizFromNote } from '@/modules/subjects/application/use-cases'

// Reading a long handwritten PDF can take a minute or two.
export const maxDuration = 300

/** Staff: the AI drafts an unpublished quiz from this note, to check and publish. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('subject:manage')
    const { id } = await ctx.params
    const options = (await req.json().catch(() => ({}))) as { count?: unknown; difficulty?: unknown; language?: unknown }
    const quiz = await generateQuizFromNote(subjectRepository, aiQuizGenerator, loadNoteFile, {
      noteId: id,
      kind: 'staff',
      appUserId: session.user?.id ?? null,
      options,
      now: new Date(),
    })
    await recordActivity(activityRepository, {
      ...actorIds(session),
      action: 'subject_quiz.generated',
      subjectKind: 'subject_quiz',
      subjectId: quiz.id,
      summary: `AI drafted quiz “${quiz.title}” (${quiz.questionCount} questions) in ${quiz.subjectKey}`,
    })
    return NextResponse.json(quiz, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
