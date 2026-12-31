import { prisma } from '@/lib/db'
import { batched } from '@/lib/batch'
import { tickIncrement } from '@/modules/mentorship/domain/gamification'
import { COURSE_ID, AdvancedTopicsConflictError } from '../domain/advanced-topics'
import type { AdvancedTopicsRepository, AdvancedTopicRow } from '../application/ports'

const counts = { _count: { select: { questions: true, starts: true, attempts: true } } } as const
type Row = { id: string; title: string; durationMinutes: number; questionLimit: number | null; position: number; _count: { questions: number; starts: number; attempts: number } }
const toTopic = (r: Row): AdvancedTopicRow => ({ id: r.id, title: r.title, durationMinutes: r.durationMinutes, questionLimit: r.questionLimit, position: r.position, ...r._count })
const answersOf = (v: unknown) => (Array.isArray(v) ? v : []) as (number | null)[]
const attemptOf = (r: { topicId: string; score: number; total: number; correct: number; wrong: number; answers: unknown; secondsTaken: number | null }) => ({ topicId: r.topicId, score: r.score, total: r.total, correct: r.correct, wrong: r.wrong, answers: answersOf(r.answers), secondsTaken: r.secondsTaken })

/** Prisma side of Advanced Topics. */
export const advancedTopicsRepository: AdvancedTopicsRepository = {
  async getCourse() {
    const select = { enabled: true, subtitle: true } as const
    // Read on every page that shows the strip: written only the very first time.
    return (await prisma.advancedSettings.findUnique({ where: { id: COURSE_ID }, select })) ?? prisma.advancedSettings.upsert({ where: { id: COURSE_ID }, create: { id: COURSE_ID }, update: {}, select })
  },

  async saveSettings(data) {
    await prisma.advancedSettings.update({ where: { id: COURSE_ID }, data })
  },

  async listTopics() {
    return (await prisma.advancedTopic.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], include: counts })).map(toTopic)
  },

  async findTopic(id) {
    const row = await prisma.advancedTopic.findUnique({ where: { id }, include: counts })
    return row ? toTopic(row) : null
  },

  async createTopic(data) {
    const last = await prisma.advancedTopic.findFirst({ orderBy: { position: 'desc' }, select: { position: true } })
    return toTopic(await prisma.advancedTopic.create({ data: { ...data, position: (last?.position ?? -1) + 1 }, include: counts }))
  },

  async updateTopic(id, data) {
    await prisma.advancedTopic.update({ where: { id }, data })
  },

  async deleteTopic(id) {
    await prisma.advancedTopic.delete({ where: { id } })
  },

  listQuestions: batched(
    (ids) => prisma.advancedQuestion.findMany({ where: { topicId: { in: ids } }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] }),
    (q) => q.topicId,
    (rows) => rows,
  ),

  async reorderTopics(ids) {
    await prisma.$transaction(ids.map((id, position) => prisma.advancedTopic.updateMany({ where: { id }, data: { position } })))
  },

  async reorderQuestions(topicId, ids) {
    await prisma.$transaction(ids.map((id, position) => prisma.advancedQuestion.updateMany({ where: { id, topicId }, data: { position } })))
  },

  async addQuestion(topicId, data) {
    const last = await prisma.advancedQuestion.findFirst({ where: { topicId }, orderBy: { position: 'desc' }, select: { position: true } })
    return prisma.advancedQuestion.create({ data: { ...data, topicId, position: (last?.position ?? -1) + 1 } })
  },

  async updateQuestion(topicId, questionId, data) {
    const { count } = await prisma.advancedQuestion.updateMany({ where: { id: questionId, topicId }, data })
    return count > 0
  },

  async saveTranslation({ id, text, options }, data) {
    await prisma.advancedQuestion.updateMany({ where: { id, text, options: { equals: options } }, data })
  },

  async deleteQuestion(topicId, questionId) {
    const { count } = await prisma.advancedQuestion.deleteMany({ where: { id: questionId, topicId } })
    return count > 0
  },

  async startTopic(topicId, appUserId) {
    const row = await prisma.advancedStart.upsert({ where: { topicId_appUserId: { topicId, appUserId } }, create: { topicId, appUserId }, update: {} })
    return row.startedAt
  },

  findStart(topicId, appUserId) {
    return prisma.advancedStart.findUnique({ where: { topicId_appUserId: { topicId, appUserId } }, select: { activeSeconds: true, lastTickAt: true } })
  },

  async addActiveSeconds(topicId, appUserId, seconds, now) {
    const where = { topicId_appUserId: { topicId, appUserId } }
    const row = await prisma.advancedStart.findUnique({ where, select: { lastTickAt: true } })
    const add = tickIncrement(seconds, row?.lastTickAt ? now.getTime() - row.lastTickAt.getTime() : null)
    const updated = await prisma.advancedStart.update({ where, data: { activeSeconds: { increment: add }, lastTickAt: now }, select: { activeSeconds: true } })
    return updated.activeSeconds
  },

  async findAttempt(topicId, appUserId) {
    const row = await prisma.advancedAttempt.findUnique({ where: { topicId_appUserId: { topicId, appUserId } } })
    return row ? attemptOf(row) : null
  },

  async listAttempts(appUserId) {
    return (await prisma.advancedAttempt.findMany({ where: { appUserId } })).map(attemptOf)
  },

  async resetAttempt(topicId, appUserId) {
    const [a, s] = await prisma.$transaction([prisma.advancedAttempt.deleteMany({ where: { topicId, appUserId } }), prisma.advancedStart.deleteMany({ where: { topicId, appUserId } })])
    return a.count + s.count > 0
  },

  async listResults() {
    const rows = await prisma.advancedAttempt.findMany({ include: { topic: { select: { title: true } } } })
    const users = await prisma.appUser.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.appUserId))] } }, select: { id: true, name: true, email: true } })
    const names = new Map(users.map((u) => [u.id, u.name || u.email]))
    return rows.map((r) => ({ appUserId: r.appUserId, name: names.get(r.appUserId) ?? 'Unknown', topicId: r.topicId, topic: r.topic.title, score: r.score, total: r.total, correct: r.correct, wrong: r.wrong, seconds: r.secondsTaken, at: r.createdAt }))
  },

  async saveAttempt(data) {
    try {
      await prisma.advancedAttempt.create({ data })
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new AdvancedTopicsConflictError('you have already sat this exam')
      throw e
    }
  },
}
