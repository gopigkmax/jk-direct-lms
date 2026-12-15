import { prisma } from '@/lib/db'
import { deactivatedPersonIds } from '@/lib/deactivated-people'
import type { ProgrammeRepository, SplitWrite, NewChoiceQuestion, QuestionPatch } from '../application/ports'
import { Prisma } from '@/generated/prisma/client'
import { readSavedAnswers, type AttemptRow, type SavedAnswer } from '../domain/programme'
import { racesForSpeed, tickIncrement } from '../domain/gamification'
import { examSlots, todayInAppZone } from '../domain/schedule'

type AttemptDb = Omit<AttemptRow, 'answers'> & { answers: unknown }
const toAttempt = (r: AttemptDb): AttemptRow => ({ ...r, answers: (Array.isArray(r.answers) ? r.answers : []) as (number | null)[] })

const fileSelect = { id: true, dayId: true, appUserId: true, filename: true, contentType: true, bytes: true, pageCount: true, notesEnd: true, questionsBankedAt: true, language: true, createdAt: true } as const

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

  addFile(data: { language: string; dayId: string; appUserId: string | null; storageKey: string; filename: string; contentType: string; bytes: number; pageCount: number }) {
    return prisma.programmeFile.create({ data, select: fileSelect })
  }

  async setNotesEnd(id: string, end: number) {
    await prisma.programmeFile.updateMany({ where: { id }, data: { notesEnd: end } })
  }

  async setQuestionsBanked(ids: string[]) {
    await prisma.programmeFile.updateMany({ where: { id: { in: ids } }, data: { questionsBankedAt: new Date() } })
  }

  async daysToCollect(programmeId: string) {
    const rows = await prisma.programmeFile.findMany({
      where: { appUserId: null, questionsBankedAt: null, day: { programmeId } },
      select: { day: { select: { dayNumber: true } } },
    })
    return [...new Set(rows.map((r) => r.day.dayNumber))].sort((a, b) => a - b)
  }

  async teacherFiles(dayId: string) {
    const rows = await prisma.programmeFile.findMany({
      where: { dayId, appUserId: null },
      orderBy: { createdAt: 'asc' },
      include: { day: { select: { programmeId: true, dayNumber: true } } },
    })
    return rows.map(({ day, ...file }) => ({ ...file, programmeId: day.programmeId, dayNumber: day.dayNumber }))
  }

  async teacherFileCounts(programmeId: string) {
    const rows = await prisma.programmeFile.findMany({ where: { appUserId: null, day: { programmeId } }, select: { day: { select: { dayNumber: true } } } })
    const out: Record<number, number> = {}
    for (const r of rows) out[r.day.dayNumber] = (out[r.day.dayNumber] ?? 0) + 1
    return out
  }

  async setFileLanguage(id: string, language: string) {
    const res = await prisma.programmeFile.updateMany({ where: { id }, data: { language } })
    return res.count > 0
  }

  async deleteFile(id: string) {
    const res = await prisma.programmeFile.deleteMany({ where: { id } })
    return res.count > 0
  }

  async saveGeneratedContent(
    dayId: string,
    data: { keyFacts: string[]; questions: NewChoiceQuestion[] | null; title: { title: string; titleMl: string | null } | null; saved?: boolean },
  ) {
    const questions = data.questions
    await prisma.$transaction([
      ...(questions
        ? [prisma.dayQuestion.deleteMany({ where: { dayId } }), prisma.dayQuestion.createMany({ data: questions.map((q, i) => ({ ...q, dayId, position: i + 1 })) })]
        : []),
      prisma.programmeDay.update({
        where: { id: dayId },
        data: {
          keyFacts: data.keyFacts,
          // A staff save keeps when the AI last read the notes; a new AI read is a draft until staff save it.
          ...(data.saved ? { savedAt: new Date() } : { aiGeneratedAt: new Date(), savedAt: null }),
          ...(data.title ? { title: data.title.title, titleMl: data.title.titleMl } : {}),
        },
      }),
    ])
  }

  async clearDayContent(dayId: string, dayNumber: number) {
    await prisma.$transaction([
      prisma.dayQuestion.deleteMany({ where: { dayId } }),
      prisma.programmeDay.update({ where: { id: dayId }, data: { title: `Day ${dayNumber}`, titleMl: null, keyFacts: [], aiGeneratedAt: null, savedAt: null } }),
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

  async listDayChecks(enrolmentId: string) {
    const rows = await prisma.dayCheck.findMany({ where: { enrolmentId } })
    return rows.map((r) => ({ ...r, savedAnswers: readSavedAnswers(r.savedAnswers) }))
  }

  async findDayCheck(enrolmentId: string, dayNumber: number) {
    const r = await prisma.dayCheck.findUnique({ where: { enrolmentId_dayNumber: { enrolmentId, dayNumber } } })
    return r ? { ...r, savedAnswers: readSavedAnswers(r.savedAnswers) } : null
  }

  async saveDayCheck(row: { enrolmentId: string; dayNumber: number; score: number; total: number; attempts: number; passed: boolean; passedOn: string | null; studySeconds: number | null; missedQuestionIds: string[]; savedAnswers?: SavedAnswer[] | null }) {
    const { enrolmentId, dayNumber, savedAnswers, ...rest } = row
    const data = { ...rest, savedAnswers: savedAnswers ? (savedAnswers as unknown as Prisma.InputJsonValue) : Prisma.DbNull }
    await prisma.dayCheck.upsert({
      where: { enrolmentId_dayNumber: { enrolmentId, dayNumber } },
      create: { enrolmentId, dayNumber, ...data },
      update: data,
    })
  }

  async listPassesForProgramme(programmeId: string) {
    const gone = await deactivatedPersonIds()
    const rows = await prisma.dayCheck.findMany({
      where: { passed: true, enrolment: { programmeId, status: 'active', appUserId: { notIn: gone } } },
      select: { dayNumber: true, score: true, total: true, passedOn: true, studySeconds: true, enrolment: { select: { appUserId: true } } },
    })
    const ids = [...new Set(rows.map((r) => r.enrolment.appUserId))]
    const people = await prisma.appUser.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } })
    const nameOf = new Map(people.map((p) => [p.id, p.name?.trim() || p.email.split('@')[0]]))
    return rows.map((r) => ({ appUserId: r.enrolment.appUserId, name: nameOf.get(r.enrolment.appUserId) ?? 'Student', dayNumber: r.dayNumber, passedOn: r.passedOn, score: r.score, total: r.total, studySeconds: r.studySeconds }))
  }

  async recordDayStart(enrolmentId: string, dayNumber: number) {
    try {
      await prisma.dayStart.upsert({ where: { enrolmentId_dayNumber: { enrolmentId, dayNumber } }, create: { enrolmentId, dayNumber }, update: {} })
    } catch (e) {
      // Two opens at once (a double render, two tabs) both try to create the row; the loser finds it made. Fine.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return
      throw e
    }
  }

  async getActiveSeconds(enrolmentId: string, dayNumber: number) {
    const r = await prisma.dayStart.findUnique({ where: { enrolmentId_dayNumber: { enrolmentId, dayNumber } }, select: { activeSeconds: true } })
    return r?.activeSeconds ?? 0
  }

  async getFactsAcknowledgedAt(enrolmentId: string, dayNumber: number) {
    const r = await prisma.dayStart.findUnique({ where: { enrolmentId_dayNumber: { enrolmentId, dayNumber } }, select: { factsAckAt: true } })
    return r?.factsAckAt ?? null
  }

  async acknowledgeFacts(enrolmentId: string, dayNumber: number, at: Date) {
    const where = { enrolmentId_dayNumber: { enrolmentId, dayNumber } }
    await prisma.dayStart.upsert({ where, create: { enrolmentId, dayNumber, factsAckAt: at }, update: {} })
    await prisma.dayStart.updateMany({ where: { enrolmentId, dayNumber, factsAckAt: null }, data: { factsAckAt: at } })
  }

  async addActiveSeconds(enrolmentId: string, dayNumber: number, requestedSeconds: number, now: Date) {
    const where = { enrolmentId_dayNumber: { enrolmentId, dayNumber } }
    const row = await prisma.dayStart.upsert({ where, create: { enrolmentId, dayNumber, lastTickAt: now }, update: {} })
    const add = tickIncrement(requestedSeconds, row.lastTickAt ? now.getTime() - row.lastTickAt.getTime() : null)
    const updated = await prisma.dayStart.update({ where, data: { activeSeconds: { increment: add }, lastTickAt: now }, select: { activeSeconds: true } })
    return updated.activeSeconds
  }

  async listUploadsForProgramme(programmeId: string) {
    const gone = await deactivatedPersonIds()
    const rows = await prisma.programmeFile.findMany({
      where: { appUserId: { not: null, notIn: gone }, day: { programmeId } },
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
    const gone = await deactivatedPersonIds()
    const rows = await prisma.dayCheck.findMany({
      where: { dayNumber, passed: true, studySeconds: { not: null }, enrolment: { programmeId, status: 'active', appUserId: { notIn: gone } } },
      orderBy: { studySeconds: 'asc' },
      select: { studySeconds: true, score: true, total: true, enrolment: { select: { appUserId: true } } },
    }).then((all) => all.filter(racesForSpeed).slice(0, limit))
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

  listBank(programmeId: string) {
    return prisma.topicQuestion.findMany({ where: { programmeId }, orderBy: [{ dayNumber: 'asc' }, { createdAt: 'asc' }] })
  }

  async addBankQuestions(programmeId: string, dayNumber: number | null, questions: NewChoiceQuestion[], opts: { approved?: boolean } = {}) {
    const res = await prisma.topicQuestion.createMany({ data: questions.map((q) => ({ ...q, programmeId, dayNumber, pendingReview: !opts.approved })) })
    return res.count
  }

  async listQuizQuestions(programmeId: string) {
    const rows = await prisma.dayQuestion.findMany({
      where: { day: { programmeId } },
      include: { day: { select: { dayNumber: true, savedAt: true } } },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    })
    return rows.map(({ day, ...q }) => ({ ...q, dayNumber: day.dayNumber, checked: day.savedAt !== null }))
  }

  async deleteBankQuestion(id: string) {
    await prisma.topicQuestion.deleteMany({ where: { id, use: null } })
  }

  async updateQuestion(kind: 'bank' | 'exam' | 'day', id: string, patch: QuestionPatch) {
    // updateMany: a question replaced meanwhile (notes read again) is simply not written, instead of failing the batch.
    if (kind === 'bank') return void (await prisma.topicQuestion.updateMany({ where: { id }, data: patch }))
    // Only the bank has a topic and a waiting-for-approval mark.
    const data: QuestionPatch = { ...patch }
    delete data.dayNumber
    delete data.pendingReview
    if (kind === 'exam') await prisma.programmeQuestion.updateMany({ where: { id }, data })
    else await prisma.dayQuestion.updateMany({ where: { id }, data })
  }

  async removeSpareBank(programmeId: string, dayNumber: number) {
    const res = await prisma.topicQuestion.deleteMany({ where: { programmeId, dayNumber, use: null, pendingReview: false } })
    return res.count
  }

  async applySplit(write: SplitWrite) {
    await prisma.$transaction(
      async (tx) => {
        for (const e of write.exams) {
          const start = (await tx.programmeQuestion.aggregate({ where: { examId: e.examId }, _max: { position: true } }))._max.position ?? 0
          await tx.programmeQuestion.createMany({ data: e.questions.map((q, i) => ({ ...q, examId: e.examId, position: start + i + 1 })) })
        }
        const byUse = new Map<string, string[]>()
        for (const a of write.assign) byUse.set(a.use, [...(byUse.get(a.use) ?? []), a.id])
        // `use: null` in the filter: a question that got a use in the meantime is never given a second one.
        for (const [use, ids] of byUse) await tx.topicQuestion.updateMany({ where: { id: { in: ids }, use: null }, data: { use } })
      },
      { timeout: 60_000 },
    )
  }

  async getExamSeconds(examId: string, enrolmentId: string) {
    const r = await prisma.examStart.findUnique({ where: { examId_enrolmentId: { examId, enrolmentId } }, select: { activeSeconds: true } })
    return r?.activeSeconds ?? 0
  }

  async addExamSeconds(examId: string, enrolmentId: string, requestedSeconds: number, now: Date) {
    const where = { examId_enrolmentId: { examId, enrolmentId } }
    const row = await prisma.examStart.upsert({ where, create: { examId, enrolmentId, lastTickAt: now }, update: {} })
    const add = tickIncrement(requestedSeconds, row.lastTickAt ? now.getTime() - row.lastTickAt.getTime() : null)
    const updated = await prisma.examStart.update({ where, data: { activeSeconds: { increment: add }, lastTickAt: now }, select: { activeSeconds: true } })
    return updated.activeSeconds
  }

  async findPersonByEmail(email: string) {
    const u = await prisma.appUser.findUnique({ where: { email }, select: { id: true, email: true, name: true, status: true } })
    return u && u.status === 'active' ? { id: u.id, email: u.email, name: u.name } : null
  }

  findActiveEnrolment(appUserId: string) {
    return prisma.enrolment.findFirst({ where: { appUserId, status: 'active' }, orderBy: { createdAt: 'desc' } })
  }

  // One place per person per programme: someone removed and added back gets their ended place re-opened
  // with the new start date (their earlier results stay with it), instead of a second row the database refuses.
  createEnrolment(data: { programmeId: string; appUserId: string; startsOn: string }) {
    return prisma.enrolment.upsert({
      where: { programmeId_appUserId: { programmeId: data.programmeId, appUserId: data.appUserId } },
      create: data,
      update: { status: 'active', startsOn: data.startsOn },
    })
  }

  async listEnrolments(programmeId: string) {
    const gone = await deactivatedPersonIds()
    const rows = await prisma.enrolment.findMany({
      where: { programmeId, status: 'active', appUserId: { notIn: gone } },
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
