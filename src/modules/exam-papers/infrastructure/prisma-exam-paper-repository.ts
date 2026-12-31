import { prisma } from '@/lib/db'
import type { ExamPaperRepository, NewPaperQuestion, PaperAttemptRow, PaperStart } from '../application/ports'

const examSelect = { id: true, key: true, name: true } as const
const paperSelect = { id: true, examId: true, year: true, title: true, published: true, filename: true, contentType: true, source: true, createdAt: true, storageKey: true, bytes: true, durationMinutes: true, pscCode: true, keyStorageKey: true, keyFilename: true } as const
const questionSelect = { id: true, paperId: true, position: true, text: true, options: true, correctIndex: true, explanation: true, number: true, deleted: true } as const
const asked = { deleted: false } as const
type StartDb = Omit<PaperStart, 'answers'> & { answers: unknown }
const toStart = (r: StartDb): PaperStart => ({ ...r, answers: (Array.isArray(r.answers) ? r.answers : []) as (number | null)[] })
type AttemptDb = Omit<PaperAttemptRow, 'answers'> & { answers: unknown }
const toAttempt = (r: AttemptDb): PaperAttemptRow => ({ ...r, answers: (Array.isArray(r.answers) ? r.answers : []) as (number | null)[] })

/** The only place in the exam-papers module that knows about Prisma. */
export class PrismaExamPaperRepository implements ExamPaperRepository {
  async listExams(includeDrafts: boolean) {
    const exams = await prisma.pscExam.findMany({
      select: {
        ...examSelect,
        papers: { where: includeDrafts ? {} : { published: true }, select: { _count: { select: { questions: { where: asked } } } } },
      },
    })
    return exams.map(({ papers, ...e }) => ({ ...e, papers: papers.length, questions: papers.reduce((n, p) => n + p._count.questions, 0) }))
  }

  findExamByKey(key: string) {
    return prisma.pscExam.findUnique({ where: { key }, select: examSelect })
  }

  findExamById(id: string) {
    return prisma.pscExam.findUnique({ where: { id }, select: examSelect })
  }

  upsertExam(key: string, name: string) {
    return prisma.pscExam.upsert({ where: { key }, create: { key, name }, update: {}, select: examSelect })
  }

  async listPapers(examId: string, includeDrafts: boolean) {
    const rows = await prisma.examPaper.findMany({
      where: includeDrafts ? { examId } : { examId, published: true },
      select: { ...paperSelect, questions: { select: { deleted: true } } },
    })
    return rows.map(({ questions, ...p }) => {
      const questionCount = questions.filter((q) => !q.deleted).length
      return { ...p, questionCount, cancelledCount: questions.length - questionCount }
    })
  }

  findPaper(id: string) {
    return prisma.examPaper.findUnique({ where: { id }, select: paperSelect })
  }

  addPaper(data: Parameters<ExamPaperRepository['addPaper']>[0]) {
    return prisma.examPaper.create({ data, select: paperSelect })
  }

  async updatePaper(id: string, data: Parameters<ExamPaperRepository['updatePaper']>[1]) {
    await prisma.examPaper.update({ where: { id }, data })
  }

  async setPaperFile(id: string, file: { storageKey: string; filename: string; contentType: string; bytes: number }) {
    await prisma.examPaper.update({ where: { id }, data: file })
  }

  async setKeyFile(id: string, file: { keyStorageKey: string; keyFilename: string }) {
    await prisma.examPaper.update({ where: { id }, data: file })
  }

  async importedCodes(codes: string[]) {
    const rows = await prisma.examPaper.findMany({ where: { pscCode: { in: codes } }, select: { pscCode: true } })
    return rows.flatMap((r) => (r.pscCode ? [r.pscCode] : []))
  }

  async rejectedCodes(codes: string[]) {
    const rows = await prisma.examPaperImportSkip.findMany({ where: { pscCode: { in: codes } }, select: { pscCode: true } })
    return rows.map((r) => r.pscCode)
  }

  async recordRejected(pscCode: string, reason: string) {
    await prisma.examPaperImportSkip.upsert({ where: { pscCode }, create: { pscCode, reason }, update: { reason, failedAt: new Date() } })
  }

  async deletePaper(id: string) {
    await prisma.examPaper.delete({ where: { id } })
  }

  listQuestions(paperId: string) {
    return prisma.examPaperQuestion.findMany({ where: { paperId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: questionSelect })
  }

  listPublishedQuestions(examId: string) {
    return prisma.examPaperQuestion.findMany({ where: { paper: { examId, published: true }, ...asked }, orderBy: [{ paperId: 'asc' }, { position: 'asc' }], select: questionSelect })
  }

  async addQuestions(paperId: string, questions: NewPaperQuestion[]) {
    return prisma.$transaction(async (tx) => {
      const last = await tx.examPaperQuestion.aggregate({ where: { paperId }, _max: { position: true } })
      const start = (last._max.position ?? -1) + 1
      // A batch read from a PSC paper keeps the paper's order.
      questions = [...questions].sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity))
      const { count } = await tx.examPaperQuestion.createMany({ data: questions.map((q, i) => ({ ...q, paperId, position: start + i })) })
      return count
    })
  }

  async updateQuestion(paperId: string, questionId: string, { text, options, correctIndex, explanation }: { text: string; options: string[]; correctIndex: number; explanation: string | null }) {
    const { count } = await prisma.examPaperQuestion.updateMany({ where: { id: questionId, paperId }, data: { text, options, correctIndex, explanation } })
    return count > 0
  }

  async deleteQuestion(paperId: string, questionId: string) {
    const { count } = await prisma.examPaperQuestion.deleteMany({ where: { id: questionId, paperId } })
    return count > 0
  }

  async listAttempts(examId: string, appUserId: string) {
    const rows = await prisma.examPaperAttempt.findMany({ where: { examId, appUserId }, orderBy: { createdAt: 'desc' } })
    return rows.map(toAttempt)
  }

  async saveAttempt(data: Omit<PaperAttemptRow, 'id' | 'createdAt'>) {
    return toAttempt(await prisma.examPaperAttempt.create({ data }))
  }

  async findStart(paperId: string, appUserId: string) {
    const row = await prisma.examPaperStart.findUnique({ where: { paperId_appUserId: { paperId, appUserId } } })
    return row && toStart(row)
  }

  async createStart(data: Parameters<ExamPaperRepository['createStart']>[0]) {
    const { paperId, appUserId } = data
    return toStart(await prisma.examPaperStart.upsert({ where: { paperId_appUserId: { paperId, appUserId } }, create: data, update: {} }))
  }

  async saveStartAnswers(startId: string, answers: (number | null)[]) {
    await prisma.examPaperStart.updateMany({ where: { id: startId }, data: { answers } })
  }

  async deleteStart(startId: string) {
    await prisma.examPaperStart.deleteMany({ where: { id: startId } })
  }

  async closeStart(startId: string, attempt: Omit<PaperAttemptRow, 'id' | 'createdAt'>) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.examPaperStart.deleteMany({ where: { id: startId } })
      if (count === 0) return false
      await tx.examPaperAttempt.create({ data: attempt })
      return true
    })
  }
}

export const examPaperRepository: ExamPaperRepository = new PrismaExamPaperRepository()
