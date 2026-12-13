import 'server-only'
import { prisma } from '@/lib/db'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getJourney, listProgrammes, listStudentAnalyses, type Journey } from '@/modules/mentorship/application/use-cases'
import { classSummary } from '@/modules/mentorship/domain/class-summary'
import { isDayOpenToStudents } from '@/modules/mentorship/domain/programme'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { listSubjectCards } from '@/modules/subjects/application/use-cases'
import type { StudyFacts } from '../application/ports'
import { bankQuestionUsable, behindToday, contentPlan, studentVibe, weakSubjects, weakTopics, type DayScore, type PoolQuestion, type StudentVibe } from '../domain/companion'

/**
 * What Mithra reads from the rest of the app, through those modules' own use-cases where they have
 * one. Read-only: the companion never changes study records.
 */

const dayScores = (journey: Journey): DayScore[] =>
  journey.dayLog.map((d) => ({
    dayNumber: d.dayNumber,
    title: d.title,
    score: d.score,
    total: d.total,
  }))

/** The class programme: the published one with the most students (as Progress and the leaderboard pick it). */
async function classProgramme() {
  const programmes = await listProgrammes(programmeRepository, {
    canManage: true,
  })
  return [...programmes].sort((a, b) => Number(b.published) - Number(a.published) || b.students - a.students)[0] ?? null
}


/** The class programme's students, read once for the staff cards. */
async function classToday(today: string) {
  const programme = await classProgramme()
  if (!programme) return null
  const analyses = await listStudentAnalyses(programmeRepository, programme.id, today)
  const rows = analyses.map((a) => ({
    appUserId: a.appUserId,
    name: a.name,
    begun: a.analysis.elapsed > 0,
    doneToday: a.analysis.recent.at(-1)?.mark === 'done',
    missedDays: a.analysis.missed,
  }))
  return { programme: programme.title, analyses, rows }
}

/** What the class programme has been filled with so far, for the staff brief. */
async function classContent() {
  const programme = await classProgramme()
  if (!programme) return null
  const [days, exams] = await Promise.all([
    prisma.programmeDay.findMany({ where: { programmeId: programme.id }, select: { dayNumber: true, notes: true, _count: { select: { questions: true, files: { where: { appUserId: null } } } } } }),
    prisma.programmeExam.findMany({ where: { programmeId: programme.id }, select: { dayNumber: true, _count: { select: { questions: true } } } }),
  ])
  return contentPlan(
    days.map((d) => ({ dayNumber: d.dayNumber, hasNotes: !!d.notes?.trim() || d._count.files > 0, questions: d._count.questions })),
    exams.map((e) => ({ dayNumber: e.dayNumber, questions: e._count.questions })),
    PROGRAMME_DAYS,
  )
}

/** How the student is doing, from their 90-day journey (see studentVibe). */
function vibeOf(journey: Journey | null): StudentVibe {
  if (!journey || journey.currentDay < 1) return 'new'
  const scored = journey.dayLog.filter((d) => d.score !== null && d.total)
  const avg = scored.length >= 2 ? scored.reduce((n, d) => n + ((d.score ?? 0) / (d.total ?? 1)) * 100, 0) / scored.length : null
  return studentVibe({
    started: true,
    missedLastWeek: journey.days.filter((d) => d.state === 'behind' && d.dayNumber > journey.currentDay - 7).length,
    avgScorePct: avg,
    streak: journey.streak,
  })
}

export const studyFacts: StudyFacts = {
  async coachContext(appUserId, name, today) {
    const [journey, subjects] = await Promise.all([getJourney(programmeRepository, appUserId, today), listSubjectCards(subjectRepository, { canManage: false, appUserId })])
    const day = journey?.today ? await programmeRepository.findDay(journey.programme.id, journey.today.dayNumber) : null
    return {
      name,
      programme: journey?.programme.title ?? null,
      targetExam: journey?.programme.targetExam ?? null,
      currentDay: journey && journey.currentDay >= 1 ? journey.currentDay : null,
      today: day && isDayOpenToStudents(day) ? { title: day.title, keyFacts: day.keyFacts, notes: day.notes } : null,
      streak: journey?.streak ?? null,
      weak: journey ? weakTopics(dayScores(journey)) : [],
      weakSubjects: weakSubjects(subjects),
      vibe: vibeOf(journey),
    }
  },

  async vibe(appUserId, today) {
    return vibeOf(await getJourney(programmeRepository, appUserId, today))
  },

  async assistantContext(name, today) {
    const [cls, content] = await Promise.all([classToday(today), classContent()])
    if (!cls) return { name, programme: null, started: null, doneToday: null, needsAttention: null, avgAttendance: null, behind: [], top: [], content }
    const summary = classSummary(cls.analyses, { top: 5 })
    return {
      name,
      programme: cls.programme,
      started: summary.started,
      doneToday: summary.doneToday,
      needsAttention: summary.needsAttention,
      avgAttendance: summary.avgAttendance === null ? null : Math.round(summary.avgAttendance),
      behind: behindToday(cls.programme, cls.rows).notDoneToday.slice(0, 15),
      top: summary.top.map((p) => ({ name: p.name, score: Math.round(p.score) })),
      content,
    }
  },

  async weakAreas(appUserId, today) {
    const [journey, subjects] = await Promise.all([getJourney(programmeRepository, appUserId, today), listSubjectCards(subjectRepository, { canManage: false, appUserId })])
    const missedDays = journey ? journey.days.filter((d) => d.state === 'behind').map((d) => d.dayNumber) : []
    const taken = journey?.exams.flatMap((e) => (e.attempt && e.attempt.total ? [(e.attempt.score / e.attempt.total) * 100] : [])) ?? []
    return {
      topics: journey ? weakTopics(dayScores(journey)) : [],
      subjects: weakSubjects(subjects),
      missedDays,
      examPct: taken.length ? Math.round(taken.reduce((a, b) => a + b, 0) / taken.length) : null,
    }
  },

  async todayTopic(appUserId, today) {
    const journey = await getJourney(programmeRepository, appUserId, today)
    const day = journey?.today
    if (!journey || !day || !day.title) return null
    return {
      dayNumber: day.dayNumber,
      title: day.title,
      href: `${journey.links.dayBase}/${day.dayNumber}`,
      done: journey.doneToday,
    }
  },

  async quizPool(appUserId, today) {
    const journey = await getJourney(programmeRepository, appUserId, today)
    if (!journey || journey.currentDay < 1) return { pool: [], weakDays: [] }
    const open = new Set((await programmeRepository.listDays(journey.programme.id)).filter((d) => d.dayNumber <= journey.currentDay && isDayOpenToStudents(d)).map((d) => d.dayNumber))
    const rows = await prisma.topicQuestion.findMany({
      where: {
        programmeId: journey.programme.id,
        dayNumber: { in: [...open] },
        // Fresh uploads wait for staff approval before a student can be asked them.
        pendingReview: false,
      },
      select: {
        id: true,
        dayNumber: true,
        text: true,
        options: true,
        correctIndex: true,
        explanation: true,
        use: true,
      },
    })
    const taken = new Set(journey.exams.filter((e) => e.attempt).map((e) => e.slot.dayNumber))
    const pool: PoolQuestion[] = rows
      .map((r) => ({ ...r, dayNumber: r.dayNumber as number }))
      .filter((r) => bankQuestionUsable(r.use, journey.currentDay, taken))
    return {
      pool,
      weakDays: weakTopics(dayScores(journey), 10).map((w) => w.dayNumber),
    }
  },

  async behind(today) {
    const cls = await classToday(today)
    return cls ? behindToday(cls.programme, cls.rows) : null
  },

  async briefing(today) {
    const cls = await classToday(today)
    if (!cls) return null
    const summary = classSummary(cls.analyses)
    const behind = behindToday(cls.programme, cls.rows)
    return {
      programme: cls.programme,
      started: summary.started,
      doneToday: summary.doneToday,
      avgAttendance: summary.avgAttendance === null ? null : Math.round(summary.avgAttendance),
      needsAttention: summary.needsAttention,
      behind: behind.notDoneToday.slice(0, 5),
      behindCount: behind.notDoneToday.length,
    }
  },

  async top(today) {
    const cls = await classToday(today)
    if (!cls) return null
    const summary = classSummary(cls.analyses, { top: 5 })
    return { programme: cls.programme, top: summary.top.map((p) => ({ name: p.name, score: Math.round(p.score), attendancePct: p.attendancePct === null ? null : Math.round(p.attendancePct) })) }
  },

  async lastStudyAt(appUserId) {
    const enrolment = await programmeRepository.findActiveEnrolment(appUserId)
    if (!enrolment) return null
    const where = { enrolmentId: enrolment.id }
    const [start, read, check] = await Promise.all([
      prisma.dayStart.findFirst({
        where,
        orderBy: { startedAt: 'desc' },
        select: { startedAt: true, lastTickAt: true },
      }),
      prisma.dayRead.findFirst({
        where,
        orderBy: { readAt: 'desc' },
        select: { readAt: true },
      }),
      prisma.dayCheck.findFirst({
        where,
        orderBy: { updatedAt: 'desc' },
        select: { updatedAt: true },
      }),
    ])
    const times = [start?.startedAt, start?.lastTickAt, read?.readAt, check?.updatedAt].filter((d): d is Date => !!d).map((d) => d.getTime())
    return times.length ? new Date(Math.max(...times)) : null
  },
}
