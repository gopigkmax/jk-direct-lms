import 'server-only'
import { prisma } from '@/lib/db'
import { resolvePermissions, type AccessRole } from '@/modules/access/domain/access-role'
import { accessRoleRepository } from '@/modules/access/infrastructure/prisma-access-role-repository'
import { classSummary } from '@/modules/mentorship/domain/class-summary'
import { dayNumberOn, slotForDay, todayInAppZone } from '@/modules/mentorship/domain/schedule'
import { getJourney, listProgrammes, listStudentAnalyses } from '@/modules/mentorship/application/use-cases'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getStudentBoard, joinedOn } from '@/modules/tasks/application/use-cases'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import type { ReminderDeps } from '../application/daily-reminders'
import { missedWork, programmeGaps, type DailyReminder, type ReminderSlot, type StaffFacts, type StudentFacts } from '../domain/reminders'
import { deliverToUser } from './push-delivery'

/** Where Messy's pictures live (public/messy/<pose>.png, made by `npm run gen:messy-icons`). */
const iconFor = (r: DailyReminder) => `/messy/${r.pose}.png`

async function recipients() {
  const people = await prisma.appUser.findMany({
    where: { status: 'active', pushSubscriptions: { some: {} } },
    select: { id: true, role: true },
  })
  const roles = new Map<string, AccessRole | null>()
  const out = []
  for (const p of people) {
    if (!roles.has(p.role)) roles.set(p.role, await accessRoleRepository.findByKey(p.role))
    out.push({ id: p.id, permissions: resolvePermissions(p.role, roles.get(p.role) ?? null) })
  }
  return out
}

async function studentFacts(appUserId: string, slot: ReminderSlot): Promise<StudentFacts> {
  const today = todayInAppZone()
  const facts: StudentFacts = { topic: null, tasksWaiting: 0, exam: null, missed: null }
  if (slot === 'topic' || slot === 'exam') {
    const journey = await getJourney(programmeRepository, appUserId, today)
    if (journey) {
      const day = journey.today
      if (slot === 'topic' && day && day.hasNotes && !journey.doneToday) facts.topic = { dayNumber: day.dayNumber, url: `${journey.links.dayBase}/${day.dayNumber}` }
      // Open, with questions in it, and not sat yet: a student who has taken it is not nudged again.
      const open = journey.exams.find((e) => e.state === 'open' && e.questionCount > 0 && !e.attempt)
      if (slot === 'exam' && open) facts.exam = { examId: open.examId, kind: open.slot.kind, url: `${journey.links.examBase}/${open.examId}` }
    }
  }
  if (slot === 'missed') {
    const [journey, person] = await Promise.all([
      getJourney(programmeRepository, appUserId, today),
      prisma.appUser.findUnique({ where: { id: appUserId }, select: { name: true } }),
    ])
    if (journey) facts.missed = missedWork({ name: person?.name ?? null, currentDay: journey.currentDay, dayBase: journey.links.dayBase, days: journey.days, exams: journey.exams })
  }
  if (slot === 'tasks') {
    const board = await getStudentBoard(taskRepository, appUserId, today, await joinedOn(taskRepository, appUserId))
    facts.tasksWaiting = board.filter((w) => w.tag === 'this').flatMap((w) => w.cards).filter((c) => c.progress.status === 'open' || c.progress.status === 'due_today').length
  }
  return facts
}

async function staffFacts(): Promise<StaffFacts> {
  const today = todayInAppZone()
  const facts: StaffFacts = { emptyProgrammes: 0, topicsWithoutNotes: 0, examsToAdd: 0, studentsNeedingAttention: 0, questionsWaiting: 0 }
  const programmes = await listProgrammes(programmeRepository, { canManage: true })
  await Promise.all(
    programmes.map(async (p) => {
      const [days, exams, enrolments, students, bank] = await Promise.all([
        programmeRepository.listDays(p.id),
        programmeRepository.listExams(p.id),
        programmeRepository.listEnrolments(p.id),
        listStudentAnalyses(programmeRepository, p.id, today),
        programmeRepository.listBank(p.id),
      ])
      const active = enrolments.filter((e) => e.status === 'active')
      const gaps = programmeGaps({
        students: active.length,
        currentDay: Math.max(0, ...active.map((e) => dayNumberOn(e.startsOn, today))),
        daysWithNotes: days.map((d) => d.dayNumber),
        exams: exams.map((e) => ({ dayNumber: e.dayNumber, windowDays: slotForDay(e.dayNumber)?.windowDays ?? 3, questionCount: e.questionCount })),
      })
      if (gaps.empty) facts.emptyProgrammes += 1
      facts.topicsWithoutNotes += gaps.topicsMissing
      facts.examsToAdd += gaps.examsMissing
      facts.studentsNeedingAttention += classSummary(students).needsAttention
      facts.questionsWaiting += bank.filter((q) => q.pendingReview).length
    }),
  )
  return facts
}

export const reminderDeps: ReminderDeps = {
  recipients,
  studentFacts,
  staffFacts,
  send: (appUserId, r) =>
    deliverToUser(appUserId, { title: r.title, body: '', url: r.url, tag: r.tag, icon: iconFor(r), renotify: false }),
}
