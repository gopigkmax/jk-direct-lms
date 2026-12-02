import { prisma } from '@/lib/db'
import type { ProgrammeRepository } from '../application/ports'
import type { AttemptRow } from '../domain/programme'
import { tickIncrement } from '../domain/gamification'
import { examSlots, todayInAppZone } from '../domain/schedule'

type AttemptDb = Omit<AttemptRow, 'answers'> & { answers: unknown }
const toAttempt = (r: AttemptDb): AttemptRow => ({ ...r, answers: (Array.isArray(r.answers) ? r.answers : []) as (number | null)[] })

const fileSelect = { id: true, dayId: true, appUserId: true, filename: true, contentType: true, bytes: true, pageCount: true, createdAt: true } as const

/** The only place in the mentorship module that knows about Prisma. */
export class PrismaProgrammeRepository implements ProgrammeRepository {
  async listProgrammes(opts: { includeDrafts: boolean }) {
    const rows = await prisma.programme.findMany({
      where: opts.includeDrafts ? {} : { published: true },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { enrolments: true, days: true } } },
    })
    return rows.map(({ _count, ...p }) => ({ ...p, students: _count.enrolments, daysFilled: _count.days }))
  }

  findProgramme(id: string) {
    return prisma.programme.findUnique({ where: { id } })
  }

  createProgramme(data: { title: string; targetExam: string | null; description: string | null }) {
    return prisma.programme.create({
      data: { ...data, exams: { create: examSlots().map((s) => ({ dayNumber: s.dayNumber })) } },
    })
  }

  async setPublished(id: string, published: boolean) {
    await prisma.programme.update({ where: { id }, data: { published } })
  }

  updateProgramme(id: string, data: { title: string; targetExam: string | null; description: string | null }) {
    return prisma.programme.update({ where: { id }, data })
  }

  async deleteProgramme(id: string) {
    await prisma.programme.delete({ where: { id } })
  }

  async listProgrammeFileKeys(id: string) {
    const rows = await prisma.programmeFile.findMany({ where: { day: { programmeId: id } }, select: { storageKey: true } })
    return rows.map((r) => r.storageKey)
  }

  async endEnrolment(programmeId: string, enrolmentId: string) {
    const res = await prisma.enrolment.updateMany({ where: { id: enrolmentId, programmeId, status: 'active' }, data: { status: 'ended' } })
    return res.count > 0
  }

  listDays(programmeId: string) {
    return prisma.programmeDay.findMany({ where: { programmeId }, orderBy: { dayNumber: 'asc' } })
  }

  findDay(programmeId: string, dayNumber: number) {
    return prisma.programmeDay.findUnique({ where: { programmeId_dayNumber: { programmeId, dayNumber } } })
  }

  upsertDay(programmeId: string, data: { dayNumber: number; title: string; titleMl: string | null; notes: string | null; keyFacts?: string[] }) {
    const { dayNumber, ...rest } = data
    return prisma.programmeDay.upsert({
      where: { programmeId_dayNumber: { programmeId, dayNumber } },
      create: { programmeId, dayNumber, ...rest },
      update: rest,
    })
  }

  listFiles(dayId: string) {
    return prisma.programmeFile.findMany({ where: { dayId }, orderBy: { createdAt: 'asc' }, select: fileSelect })
  }

  async findFile(id: string) {
    const f = await prisma.programmeFile.findUnique({ where: { id }, include: { day: { select: { programmeId: true, dayNumber: true } } } })
    if (!f) return null
    const { day, ...file } = f
    return { ...file, programmeId: day.programmeId, dayNumber: day.dayNumber }
  }

  addFile(data: { dayId: string; appUserId: string | null; storageKey: string; filename: string; contentType: string; bytes: number; pageCount: number }) {
    return prisma.programmeFile.create({ data, select: fileSelect })
  }

  async firstTeacherFile(dayId: string) {
    const f = await prisma.programmeFile.findFirst({
      where: { dayId, appUserId: null },
      orderBy: { createdAt: 'asc' },
      include: { day: { select: { programmeId: true, dayNumber: true } } },
    })
    if (!f) return null
    const { day, ...file } = f
    return { ...file, programmeId: day.programmeId, dayNumber: day.dayNumber }
  }

  async saveGeneratedContent(
    dayId: string,
    data: { keyFacts: string[]; questions: { text: string; options: string[]; correctIndex: number; explanation: string | null }[]; title: { title: string; titleMl: string | null } | null },
  ) {
    await prisma.$transaction([
      prisma.dayQuestion.deleteMany({ where: { dayId } }),
      prisma.dayQuestion.createMany({ data: data.questions.map((q, i) => ({ ...q, dayId, position: i + 1 })) }),
      prisma.programmeDay.update({
        where: { id: dayId },
        data: { keyFacts: data.keyFacts, aiGeneratedAt: new Date(), ...(data.title ? { title: data.title.title, titleMl: data.title.titleMl } : {}) },
      }),
    ])
  }

  listDayQuestions(dayId: string) {
    return prisma.dayQuestion.findMany({ where: { dayId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] })
  }

  async addDayQuestion(dayId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }) {
    const last = await prisma.dayQuestion.aggregate({ where: { dayId }, _max: { position: true } })
    return prisma.dayQuestion.create({ data: { ...data, dayId, position: (last._max.position ?? 0) + 1 } })
  }

  async deleteDayQuestion(programmeId: string, questionId: string) {
    const res = await prisma.dayQuestion.deleteMany({ where: { id: questionId, day: { programmeId } } })
    return res.count > 0
  }

  async findDayQuestions(ids: string[]) {
    const rows = await prisma.dayQuestion.findMany({ where: { id: { in: ids } }, include: { day: { select: { dayNumber: true } } } })
    return rows.map(({ day, ...q }) => ({ ...q, dayNumber: day.dayNumber }))
  }

  listDayChecks(enrolmentId: string) {
    return prisma.dayCheck.findMany({ where: { enrolmentId } })
  }

  findDayCheck(enrolmentId: string, dayNumber: number) {
    return prisma.dayCheck.findUnique({ where: { enrolmentId_dayNumber: { enrolmentId, dayNumber } } })
  }

  async saveDayCheck(row: { enrolmentId: string; dayNumber: number; score: number; total: number; attempts: number; passed: boolean; passedOn: string | null; studySeconds: number | null; missedQuestionIds: string[] }) {
    const { enrolmentId, dayNumber, ...data } = row
    await prisma.dayCheck.upsert({
      where: { enrolmentId_dayNumber: { enrolmentId, dayNumber } },
      create: row,
      update: data,
    })
  }

  async listPassesForProgramme(programmeId: string) {
    const rows = await prisma.dayCheck.findMany({
      where: { passed: true, enrolment: { programmeId, status: 'active' } },
      select: { dayNumber: true, score: true, passedOn: true, studySeconds: true, enrolment: { select: { appUserId: true } } },
    })
    const ids = [...new Set(rows.map((r) => r.enrolment.appUserId))]
    const people = await prisma.appUser.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } })
    const nameOf = new Map(people.map((p) => [p.id, p.name?.trim() || p.email.split('@')[0]]))
    return rows.map((r) => ({ appUserId: r.enrolment.appUserId, name: nameOf.get(r.enrolment.appUserId) ?? 'Student', dayNumber: r.dayNumber, passedOn: r.passedOn, score: r.score, studySeconds: r.studySeconds }))
  }

  async recordDayStart(enrolmentId: string, dayNumber: number) {
    await prisma.dayStart.upsert({ where: { enrolmentId_dayNumber: { enrolmentId, dayNumber } }, create: { enrolmentId, dayNumber }, update: {} })
  }

  async getActiveSeconds(enrolmentId: string, dayNumber: number) {
    const r = await prisma.dayStart.findUnique({ where: { enrolmentId_dayNumber: { enrolmentId, dayNumber } }, select: { activeSeconds: true } })
    return r?.activeSeconds ?? 0
  }

  async addActiveSeconds(enrolmentId: string, dayNumber: number, requestedSeconds: number, now: Date) {
    const where = { enrolmentId_dayNumber: { enrolmentId, dayNumber } }
    const row = await prisma.dayStart.upsert({ where, create: { enrolmentId, dayNumber, lastTickAt: now }, update: {} })
    const add = tickIncrement(requestedSeconds, row.lastTickAt ? now.getTime() - row.lastTickAt.getTime() : null)
    const updated = await prisma.dayStart.update({ where, data: { activeSeconds: { increment: add }, lastTickAt: now }, select: { activeSeconds: true } })
    return updated.activeSeconds
  }

  async listUploadsForProgramme(programmeId: string) {
    const rows = await prisma.programmeFile.findMany({
      where: { appUserId: { not: null }, day: { programmeId } },
      orderBy: { createdAt: 'asc' },
      select: { appUserId: true, createdAt: true, day: { select: { dayNumber: true } } },
    })
    const first = new Map<string, { appUserId: string; dayNumber: number; on: string }>()
    for (const r of rows) {
      const key = r.appUserId + ':' + r.day.dayNumber
      if (!first.has(key)) first.set(key, { appUserId: r.appUserId as string, dayNumber: r.day.dayNumber, on: todayInAppZone(r.createdAt) })
    }
    return [...first.values()]
  }

  async listFastest(programmeId: string, dayNumber: number, limit: number) {
    const rows = await prisma.dayCheck.findMany({
      where: { dayNumber, passed: true, studySeconds: { not: null }, enrolment: { programmeId, status: 'active' } },
      orderBy: { studySeconds: 'asc' },
      take: limit,
      select: { studySeconds: true, enrolment: { select: { appUserId: true } } },
    })
    const ids = rows.map((r) => r.enrolment.appUserId)
    const people = await prisma.appUser.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } })
    const nameOf = new Map(people.map((p) => [p.id, p.name?.trim() || p.email.split('@')[0]]))
    return rows.map((r) => ({ appUserId: r.enrolment.appUserId, name: nameOf.get(r.enrolment.appUserId) ?? 'Student', seconds: r.studySeconds as number }))
  }

  async countExamAttempts(examId: string) {
    return prisma.examAttempt.count({ where: { examId } })
  }

  async listExams(programmeId: string) {
    const rows = await prisma.programmeExam.findMany({
      where: { programmeId },
      orderBy: { dayNumber: 'asc' },
      include: { _count: { select: { questions: true } } },
    })
    return rows.map(({ _count, ...e }) => ({ ...e, questionCount: _count.questions }))
  }

  findExam(id: string) {
    return prisma.programmeExam.findUnique({ where: { id } })
  }

  listQuestions(examId: string) {
    return prisma.programmeQuestion.findMany({ where: { examId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] })
  }

  async addQuestion(examId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }) {
    const last = await prisma.programmeQuestion.aggregate({ where: { examId }, _max: { position: true } })
    return prisma.programmeQuestion.create({ data: { ...data, examId, position: (last._max.position ?? 0) + 1 } })
  }

  async findPersonByEmail(email: string) {
    const u = await prisma.appUser.findUnique({ where: { email }, select: { id: true, email: true, name: true, status: true } })
    return u && u.status === 'active' ? { id: u.id, email: u.email, name: u.name } : null
  }

  findActiveEnrolment(appUserId: string) {
    return prisma.enrolment.findFirst({ where: { appUserId, status: 'active' }, orderBy: { createdAt: 'desc' } })
  }

  createEnrolment(data: { programmeId: string; appUserId: string; startsOn: string }) {
    return prisma.enrolment.create({ data })
  }

  async listEnrolments(programmeId: string) {
    const rows = await prisma.enrolment.findMany({
      where: { programmeId, status: 'active' },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { reads: true, attempts: true } } },
    })
    const people = await prisma.appUser.findMany({
      where: { id: { in: rows.map((r) => r.appUserId) } },
      select: { id: true, email: true, name: true },
    })
    const byId = new Map(people.map((p) => [p.id, p]))
    return rows.map(({ _count, ...e }) => ({ ...e, person: byId.get(e.appUserId) ?? null, daysRead: _count.reads, examsTaken: _count.attempts }))
  }

  async listReadDays(enrolmentId: string) {
    const rows = await prisma.dayRead.findMany({ where: { enrolmentId }, select: { dayNumber: true } })
    return rows.map((r) => r.dayNumber)
  }

  async markRead(enrolmentId: string, dayNumber: number) {
    await prisma.dayRead.upsert({
      where: { enrolmentId_dayNumber: { enrolmentId, dayNumber } },
      create: { enrolmentId, dayNumber },
      update: {},
    })
  }

  async listAttempts(enrolmentId: string) {
    const rows = await prisma.examAttempt.findMany({ where: { enrolmentId }, include: { exam: { select: { dayNumber: true } } } })
    return rows.map(({ exam, ...a }) => ({ ...toAttempt(a), dayNumber: exam.dayNumber }))
  }

  async findAttempt(examId: string, enrolmentId: string) {
    const a = await prisma.examAttempt.findUnique({ where: { examId_enrolmentId: { examId, enrolmentId } } })
    return a ? toAttempt(a) : null
  }

  async saveAttempt(data: Omit<AttemptRow, 'id' | 'createdAt'>) {
    return toAttempt(await prisma.examAttempt.create({ data }))
  }
}

export const programmeRepository = new PrismaProgrammeRepository()
