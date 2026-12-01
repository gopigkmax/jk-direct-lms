import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { aiQuizGenerator, loadNoteFile } from '@/modules/subjects/infrastructure/ai-quiz-generator'
import { generateQuizFromNote } from '@/modules/subjects/application/use-cases'

// Reading a long handwritten PDF can take a minute or two.
export const maxDuration = 300

/** A student: the AI makes a private practice quiz from this note, ready to take. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('subject:practice')
    const { id } = await ctx.params
    const options = (await req.json().catch(() => ({}))) as { count?: unknown; difficulty?: unknown; language?: unknown }
    const quiz = await generateQuizFromNote(subjectRepository, aiQuizGenerator, loadNoteFile, {
      noteId: id,
      kind: 'practice',
      appUserId: session.user?.id ?? null,
      options,
      now: new Date(),
    })
    return NextResponse.json(quiz, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
