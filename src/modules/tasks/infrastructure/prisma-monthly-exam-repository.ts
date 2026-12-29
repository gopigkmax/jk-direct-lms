import { prisma } from '@/lib/db'
import { deactivatedPersonIds } from '@/lib/deactivated-people'
import type { MonthlyExamRepository, MonthlyExamSummary } from '../application/ports'
import { isExamSubject } from '../domain/monthly-exam'
import { TaskConflictError } from '../domain/task'

const counts = { _count: { select: { materials: true, questions: true, starts: true, attempts: true } } } as const

type Row = { id: string; subject: string; published: boolean; month: string; opensOn: string; closesOn: string; durationMinutes: number; _count: { materials: number; questions: number; starts: number; attempts: number } }
const toSummary = (r: Row): MonthlyExamSummary => ({ id: r.id, subject: isExamSubject(r.subject) ? r.subject : 'current_affairs', published: r.published, month: r.month, opensOn: r.opensOn, closesOn: r.closesOn, durationMinutes: r.durationMinutes, ...r._count })
const answersOf = (v: unknown) => (Array.isArray(v) ? v : []) as (number | null)[]

/** Prisma side of the monthly exams. */
export const monthlyExamRepository: MonthlyExamRepository = {
  async list() {
    return (await prisma.monthlyExam.findMany({ orderBy: { month: 'desc' }, include: counts })).map(toSummary)
  },

  async find(id) {
    const row = await prisma.monthlyExam.findUnique({ where: { id }, include: counts })
    return row ? toSummary(row) : null
  },

  async ensure(data) {
    const where = { month_subject: { month: data.month, subject: data.subject } }
    return toSummary(await prisma.monthlyExam.upsert({ where, create: data, update: {}, include: counts }))
  },

  async update(id, data) {
    await prisma.monthlyExam.update({ where: { id }, data })
  },

  listMaterials(examId) {
    return prisma.monthlyExamMaterial.findMany({ where: { examId }, orderBy: { createdAt: 'asc' } })
  },

  findMaterial(id) {
    return prisma.monthlyExamMaterial.findUnique({ where: { id } })
  },

  addMaterial(data) {
    return prisma.monthlyExamMaterial.create({ data })
  },

  async deleteMaterial(id) {
    await prisma.monthlyExamMaterial.delete({ where: { id } })
  },

  listQuestions(examId) {
    return prisma.monthlyExamQuestion.findMany({ where: { examId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] })
  },

  async addQuestions(examId, data) {
    const last = await prisma.monthlyExamQuestion.findFirst({ where: { examId }, orderBy: { position: 'desc' }, select: { position: true } })
    const from = (last?.position ?? -1) + 1
    await prisma.monthlyExamQuestion.createMany({ data: data.map(({ text, options, correctIndex, explanation }, i) => ({ text, options, correctIndex, explanation, examId, position: from + i })) })
  },

  async updateQuestion(examId, questionId, { text, options, correctIndex, explanation }) {
    // A changed question's Malayalam no longer matches it.
    const { count } = await prisma.monthlyExamQuestion.updateMany({ where: { id: questionId, examId }, data: { text, options, correctIndex, explanation, textMl: null, optionsMl: [], explanationMl: null, mlNote: null } })
    return count > 0
  },

  async clearQuestions(examId) {
    const { count } = await prisma.monthlyExamQuestion.deleteMany({ where: { examId } })
    return count
  },

  async deleteQuestion(examId, questionId) {
    const { count } = await prisma.monthlyExamQuestion.deleteMany({ where: { id: questionId, examId } })
    return count > 0
  },

  async startExam(examId, appUserId) {
    const row = await prisma.monthlyExamStart.upsert({ where: { examId_appUserId: { examId, appUserId } }, create: { examId, appUserId }, update: {} })
    return row.startedAt
  },

  async findStart(examId, appUserId) {
    const row = await prisma.monthlyExamStart.findUnique({ where: { examId_appUserId: { examId, appUserId } } })
    return row?.startedAt ?? null
  },

  async findAttempt(examId, appUserId) {
    const row = await prisma.monthlyExamAttempt.findUnique({ where: { examId_appUserId: { examId, appUserId } } })
    return row ? { score: row.score, total: row.total, answers: answersOf(row.answers) } : null
  },

  async saveAttempt(data) {
    try {
      await prisma.monthlyExamAttempt.create({ data })
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new TaskConflictError('you have already sat this exam')
      throw e
    }
  },

  async listMine(appUserId) {
    const [starts, attempts] = await Promise.all([
      prisma.monthlyExamStart.findMany({ where: { appUserId }, select: { examId: true } }),
      prisma.monthlyExamAttempt.findMany({ where: { appUserId }, select: { examId: true, score: true, total: true } }),
    ])
    return [...attempts, ...starts.filter((s) => !attempts.some((a) => a.examId === s.examId)).map((s) => ({ examId: s.examId, score: null, total: null }))]
  },

  async listResults(examId) {
    const rows = await prisma.monthlyExamAttempt.findMany({ where: { examId, appUserId: { notIn: await deactivatedPersonIds() } }, orderBy: [{ score: 'desc' }, { createdAt: 'asc' }] })
    const people = await prisma.appUser.findMany({ where: { id: { in: rows.map((r) => r.appUserId) } }, select: { id: true, name: true, email: true } })
    const names = new Map(people.map((p) => [p.id, p.name ?? p.email]))
    return rows.map((r) => ({ appUserId: r.appUserId, name: names.get(r.appUserId) ?? 'Removed student', score: r.score, total: r.total }))
  },
}
