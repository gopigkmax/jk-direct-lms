import { prisma } from '@/lib/db'
import { tickIncrement } from '@/modules/mentorship/domain/gamification'
import { COURSE_ID, CrashCourseConflictError } from '../domain/crash-course'
import type { CrashCourseRepository, CrashTopicRow } from '../application/ports'

const counts = { _count: { select: { questions: true, starts: true, attempts: true } } } as const
type Row = { id: string; title: string; durationMinutes: number; questionLimit: number | null; position: number; _count: { questions: number; starts: number; attempts: number } }
const toTopic = (r: Row): CrashTopicRow => ({ id: r.id, title: r.title, durationMinutes: r.durationMinutes, questionLimit: r.questionLimit, position: r.position, ...r._count })
const answersOf = (v: unknown) => (Array.isArray(v) ? v : []) as (number | null)[]
const attemptOf = (r: { topicId: string; score: number; total: number; correct: number; wrong: number; answers: unknown; secondsTaken: number | null }) => ({ topicId: r.topicId, score: r.score, total: r.total, correct: r.correct, wrong: r.wrong, answers: answersOf(r.answers), secondsTaken: r.secondsTaken })

/** Prisma side of the crash course. */
export const crashCourseRepository: CrashCourseRepository = {
  async getCourse() {
    const row = await prisma.crashCourse.upsert({ where: { id: COURSE_ID }, create: { id: COURSE_ID, heading: 'CBA Mains Exam' }, update: {} })
    return { enabled: row.enabled, heading: row.heading, subtitle: row.subtitle, examOn: row.examOn, clearedAt: row.clearedAt }
  },

  async saveSettings(data) {
    // A new exam date opens the course again for its clean-up.
    await prisma.crashCourse.update({ where: { id: COURSE_ID }, data: { ...data, clearedAt: null } })
  },

  async listTopics() {
    return (await prisma.crashTopic.findMany({ where: { courseId: COURSE_ID }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], include: counts })).map(toTopic)
  },

  async findTopic(id) {
    const row = await prisma.crashTopic.findUnique({ where: { id }, include: counts })
    return row ? toTopic(row) : null
  },

  async createTopic(data) {
    await repoCourse()
    const last = await prisma.crashTopic.findFirst({ where: { courseId: COURSE_ID }, orderBy: { position: 'desc' }, select: { position: true } })
    return toTopic(await prisma.crashTopic.create({ data: { ...data, courseId: COURSE_ID, position: (last?.position ?? -1) + 1 }, include: counts }))
  },

  async updateTopic(id, data) {
    await prisma.crashTopic.update({ where: { id }, data })
  },

  async deleteTopic(id) {
    await prisma.crashTopic.delete({ where: { id } })
  },

  listQuestions(topicId) {
    return prisma.crashQuestion.findMany({ where: { topicId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] })
  },

  async reorderTopics(ids) {
    await prisma.$transaction(ids.map((id, position) => prisma.crashTopic.updateMany({ where: { id, courseId: COURSE_ID }, data: { position } })))
  },

  async reorderQuestions(topicId, ids) {
    await prisma.$transaction(ids.map((id, position) => prisma.crashQuestion.updateMany({ where: { id, topicId }, data: { position } })))
  },

  async addQuestion(topicId, data) {
    const last = await prisma.crashQuestion.findFirst({ where: { topicId }, orderBy: { position: 'desc' }, select: { position: true } })
    return prisma.crashQuestion.create({ data: { ...data, topicId, position: (last?.position ?? -1) + 1 } })
  },

  async updateQuestion(topicId, questionId, data) {
    const { count } = await prisma.crashQuestion.updateMany({ where: { id: questionId, topicId }, data })
    return count > 0
  },

  async saveTranslation({ id, text, options }, data) {
    await prisma.crashQuestion.updateMany({ where: { id, text, options: { equals: options } }, data })
  },

  async deleteQuestion(topicId, questionId) {
    const { count } = await prisma.crashQuestion.deleteMany({ where: { id: questionId, topicId } })
    return count > 0
  },

  async clearQuestions() {
    await prisma.$transaction([
      prisma.crashQuestion.deleteMany({ where: { topic: { courseId: COURSE_ID } } }),
      prisma.crashCourse.update({ where: { id: COURSE_ID }, data: { clearedAt: new Date(), enabled: false } }),
    ])
  },

  async startTopic(topicId, appUserId) {
    const row = await prisma.crashStart.upsert({ where: { topicId_appUserId: { topicId, appUserId } }, create: { topicId, appUserId }, update: {} })
    return row.startedAt
  },

  findStart(topicId, appUserId) {
    return prisma.crashStart.findUnique({ where: { topicId_appUserId: { topicId, appUserId } }, select: { activeSeconds: true, lastTickAt: true } })
  },

  async addActiveSeconds(topicId, appUserId, seconds, now) {
    const where = { topicId_appUserId: { topicId, appUserId } }
    const row = await prisma.crashStart.findUnique({ where, select: { lastTickAt: true } })
    const add = tickIncrement(seconds, row?.lastTickAt ? now.getTime() - row.lastTickAt.getTime() : null)
    const updated = await prisma.crashStart.update({ where, data: { activeSeconds: { increment: add }, lastTickAt: now }, select: { activeSeconds: true } })
    return updated.activeSeconds
  },

  async findAttempt(topicId, appUserId) {
    const row = await prisma.crashAttempt.findUnique({ where: { topicId_appUserId: { topicId, appUserId } } })
    return row ? attemptOf(row) : null
  },

  async listAttempts(appUserId) {
    return (await prisma.crashAttempt.findMany({ where: { appUserId } })).map(attemptOf)
  },

  async resetAttempt(topicId, appUserId) {
    const [a, s] = await prisma.$transaction([prisma.crashAttempt.deleteMany({ where: { topicId, appUserId } }), prisma.crashStart.deleteMany({ where: { topicId, appUserId } })])
    return a.count + s.count > 0
  },

  async listResults() {
    const rows = await prisma.crashAttempt.findMany({ include: { topic: { select: { title: true } } } })
    const users = await prisma.appUser.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.appUserId))] } }, select: { id: true, name: true, email: true } })
    const names = new Map(users.map((u) => [u.id, u.name || u.email]))
    return rows.map((r) => ({ appUserId: r.appUserId, name: names.get(r.appUserId) ?? 'Unknown', topicId: r.topicId, topic: r.topic.title, score: r.score, total: r.total, correct: r.correct, wrong: r.wrong, seconds: r.secondsTaken, at: r.createdAt }))
  },

  async saveAttempt(data) {
    try {
      await prisma.crashAttempt.create({ data })
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new CrashCourseConflictError('you have already sat this exam')
      throw e
    }
  },
}

/** The settings row must exist before a topic can hang off it. */
async function repoCourse() {
  await crashCourseRepository.getCourse()
}
