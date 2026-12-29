import { prisma } from '@/lib/db'
import type { QuizAttemptRow, SubjectRepository } from '../application/ports'
import type { SubjectQuizEntity } from '../domain/subjects'

const noteSelect = { id: true, subjectKey: true, title: true, body: true, filename: true, contentType: true, pageCount: true, createdAt: true } as const
type AttemptDb = Omit<QuizAttemptRow, 'answers'> & { answers: unknown }
const toAttempt = (r: AttemptDb): QuizAttemptRow => ({ ...r, answers: (Array.isArray(r.answers) ? r.answers : []) as (number | null)[] })
const quizSelect = { id: true, subjectKey: true, title: true, published: true, kind: true, ownerId: true, generated: true, sourceNoteId: true } as const
type QuizDb = { id: string; subjectKey: string; title: string; published: boolean; kind: string; ownerId: string | null; generated: boolean; sourceNoteId: string | null }
const toQuiz = <T extends QuizDb>(q: T) => ({ ...q, kind: (q.kind === 'practice' ? 'practice' : 'staff') as SubjectQuizEntity['kind'] })
const STAFF = { kind: 'staff' } as const

/** The only place in the subjects module that knows about Prisma. */
export class PrismaSubjectRepository implements SubjectRepository {
  async countBySubject(includeDrafts: boolean) {
    const [notes, quizzes] = await Promise.all([
      prisma.subjectNote.groupBy({ by: ['subjectKey'], _count: { _all: true } }),
      prisma.subjectQuiz.groupBy({ by: ['subjectKey'], where: includeDrafts ? STAFF : { ...STAFF, published: true }, _count: { _all: true } }),
    ])
    const out = new Map<string, { notes: number; quizzes: number }>()
    for (const n of notes) out.set(n.subjectKey, { notes: n._count._all, quizzes: 0 })
    for (const q of quizzes) out.set(q.subjectKey, { notes: out.get(q.subjectKey)?.notes ?? 0, quizzes: q._count._all })
    return out
  }

  listNotes(subjectKey: string) {
    return prisma.subjectNote.findMany({ where: { subjectKey }, orderBy: { createdAt: 'desc' }, select: noteSelect })
  }

  findNote(id: string) {
    return prisma.subjectNote.findUnique({ where: { id }, select: { ...noteSelect, storageKey: true, bytes: true } })
  }

  addNote(data: Parameters<SubjectRepository['addNote']>[0]) {
    return prisma.subjectNote.create({ data, select: noteSelect })
  }

  async deleteNote(id: string) {
    await prisma.subjectNote.delete({ where: { id } })
  }

  async listQuizzes(subjectKey: string, includeDrafts: boolean) {
    const rows = await prisma.subjectQuiz.findMany({
      where: { subjectKey, ...STAFF, ...(includeDrafts ? {} : { published: true }) },
      orderBy: { createdAt: 'desc' },
      select: { ...quizSelect, _count: { select: { questions: true } } },
    })
    return rows.map(({ _count, ...q }) => ({ ...toQuiz(q), questionCount: _count.questions }))
  }

  async findQuiz(id: string) {
    const q = await prisma.subjectQuiz.findUnique({ where: { id }, select: quizSelect })
    return q ? toQuiz(q) : null
  }

  async createQuiz(subjectKey: string, title: string) {
    return toQuiz(await prisma.subjectQuiz.create({ data: { subjectKey, title }, select: quizSelect }))
  }

  async createGeneratedQuiz(data: Parameters<SubjectRepository['createGeneratedQuiz']>[0], questions: Parameters<SubjectRepository['createGeneratedQuiz']>[1]) {
    const q = await prisma.subjectQuiz.create({
      data: { ...data, generated: true, questions: { create: questions.map((x, position) => ({ ...x, position })) } },
      select: quizSelect,
    })
    return toQuiz(q)
  }

  async listPracticeQuizzes(ownerId: string, subjectKey: string) {
    const rows = await prisma.subjectQuiz.findMany({
      where: { subjectKey, ownerId, kind: 'practice' },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { ...quizSelect, _count: { select: { questions: true } } },
    })
    return rows.map(({ _count, ...q }) => ({ ...toQuiz(q), questionCount: _count.questions }))
  }

  countPracticeSince(ownerId: string, since: Date) {
    return prisma.subjectQuiz.count({ where: { ownerId, kind: 'practice', createdAt: { gte: since } } })
  }

  async quizzesFromNote(noteId: string, ownerId: string | null) {
    const where = ownerId ? { sourceNoteId: noteId, ownerId, kind: 'practice' } : { sourceNoteId: noteId, ...STAFF }
    const [count, questions] = await Promise.all([
      prisma.subjectQuiz.count({ where }),
      prisma.subjectQuizQuestion.findMany({ where: { quiz: where }, orderBy: { createdAt: 'desc' }, take: 150, select: { text: true } }),
    ])
    return { count, questionTexts: questions.map((q) => q.text) }
  }

  async updateQuiz(id: string, data: { title?: string; published?: boolean }) {
    await prisma.subjectQuiz.update({ where: { id }, data })
  }

  async deleteQuiz(id: string) {
    await prisma.subjectQuiz.delete({ where: { id } })
  }

  listQuestions(quizId: string) {
    return prisma.subjectQuizQuestion.findMany({ where: { quizId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] })
  }

  async addQuestion(quizId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }) {
    const last = await prisma.subjectQuizQuestion.findFirst({ where: { quizId }, orderBy: { position: 'desc' }, select: { position: true } })
    return prisma.subjectQuizQuestion.create({ data: { ...data, quizId, position: (last?.position ?? -1) + 1 } })
  }

  async updateQuestion(quizId: string, questionId: string, { text, options, correctIndex, explanation }: { text: string; options: string[]; correctIndex: number; explanation: string | null }) {
    const { count } = await prisma.subjectQuizQuestion.updateMany({ where: { id: questionId, quizId }, data: { text, options, correctIndex, explanation } })
    return count > 0
  }

  async deleteQuestion(quizId: string, questionId: string) {
    const { count } = await prisma.subjectQuizQuestion.deleteMany({ where: { id: questionId, quizId } })
    return count > 0
  }

  async listAttempts(quizIds: string[], appUserId?: string) {
    if (quizIds.length === 0) return []
    const rows = await prisma.subjectQuizAttempt.findMany({ where: { quizId: { in: quizIds }, ...(appUserId ? { appUserId } : {}) }, orderBy: { createdAt: 'desc' } })
    return rows.map(toAttempt)
  }

  async saveAttempt(data: Omit<QuizAttemptRow, 'id' | 'createdAt'>) {
    return toAttempt(await prisma.subjectQuizAttempt.create({ data }))
  }
}

export const subjectRepository: SubjectRepository = new PrismaSubjectRepository()
