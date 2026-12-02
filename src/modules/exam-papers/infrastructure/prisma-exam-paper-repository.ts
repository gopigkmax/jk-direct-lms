import { prisma } from '@/lib/db'
import type { ExamPaperRepository, PaperAttemptRow } from '../application/ports'

const examSelect = { id: true, key: true, name: true } as const
const paperSelect = { id: true, examId: true, year: true, title: true, published: true, filename: true, contentType: true, source: true, createdAt: true, storageKey: true, bytes: true } as const
const questionSelect = { id: true, paperId: true, position: true, text: true, options: true, correctIndex: true, explanation: true } as const
type AttemptDb = Omit<PaperAttemptRow, 'answers'> & { answers: unknown }
const toAttempt = (r: AttemptDb): PaperAttemptRow => ({ ...r, answers: (Array.isArray(r.answers) ? r.answers : []) as (number | null)[] })

/** The only place in the exam-papers module that knows about Prisma. */
export class PrismaExamPaperRepository implements ExamPaperRepository {
  async listExams(includeDrafts: boolean) {
    const exams = await prisma.pscExam.findMany({
      select: {
        ...examSelect,
        papers: { where: includeDrafts ? {} : { published: true }, select: { _count: { select: { questions: true } } } },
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
      select: { ...paperSelect, _count: { select: { questions: true } } },
    })
    return rows.map(({ _count, ...p }) => ({ ...p, questionCount: _count.questions }))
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

  async deletePaper(id: string) {
    await prisma.examPaper.delete({ where: { id } })
  }

  listQuestions(paperId: string) {
    return prisma.examPaperQuestion.findMany({ where: { paperId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: questionSelect })
  }

  listPublishedQuestions(examId: string) {
    return prisma.examPaperQuestion.findMany({ where: { paper: { examId, published: true } }, orderBy: [{ paperId: 'asc' }, { position: 'asc' }], select: questionSelect })
  }

  async addQuestions(paperId: string, questions: { text: string; options: string[]; correctIndex: number; explanation: string | null }[]) {
    return prisma.$transaction(async (tx) => {
      const last = await tx.examPaperQuestion.aggregate({ where: { paperId }, _max: { position: true } })
      const start = (last._max.position ?? -1) + 1
      const { count } = await tx.examPaperQuestion.createMany({ data: questions.map((q, i) => ({ ...q, paperId, position: start + i })) })
      return count
    })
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
}

export const examPaperRepository: ExamPaperRepository = new PrismaExamPaperRepository()
