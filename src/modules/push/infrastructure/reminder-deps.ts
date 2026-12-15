import 'server-only'
import { prisma } from '@/lib/db'
import { resolvePermissions, type AccessRole } from '@/modules/access/domain/access-role'
import { accessRoleRepository } from '@/modules/access/infrastructure/prisma-access-role-repository'
import { classSummary } from '@/modules/mentorship/domain/class-summary'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'
import { getDirectorJourney, getJourney, listProgrammes, listStudentAnalyses } from '@/modules/mentorship/application/use-cases'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getStudentBoard, joinedOn } from '@/modules/tasks/application/use-cases'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import type { ReminderDeps } from '../application/daily-reminders'
import type { DailyReminder, ReminderSlot, StaffFacts, StudentFacts } from '../domain/reminders'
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
  const facts: StudentFacts = { topic: null, tasksWaiting: 0, exam: null }
  if (slot === 'topic' || slot === 'exam') {
    const journey = await getJourney(programmeRepository, appUserId, today)
    if (journey) {
      const day = journey.today
      if (slot === 'topic' && day && day.hasNotes && !journey.doneToday) facts.topic = { dayNumber: day.dayNumber, url: `${journey.links.dayBase}/${day.dayNumber}` }
      // Open and not sat yet: a student who has taken it is not nudged again.
      const open = journey.exams.find((e) => e.state === 'open' && !e.attempt)
      if (slot === 'exam' && open) facts.exam = { examId: open.examId, kind: open.slot.kind, url: `${journey.links.examBase}/${open.examId}` }
    }
  }
  if (slot === 'tasks') {
    const board = await getStudentBoard(taskRepository, appUserId, today, await joinedOn(taskRepository, appUserId))
    facts.tasksWaiting = board.filter((w) => w.tag === 'this').flatMap((w) => w.cards).filter((c) => c.progress.status === 'open' || c.progress.status === 'due_today').length
  }
  return facts
}

async function staffFacts(): Promise<StaffFacts> {
  const today = todayInAppZone()
  const facts: StaffFacts = { topicsWithoutNotes: 0, studentsNeedingAttention: 0, questionsWaiting: 0 }
  const programmes = await listProgrammes(programmeRepository, { canManage: true })
  await Promise.all(
    programmes.map(async (p) => {
      const [journey, students, bank] = await Promise.all([
        getDirectorJourney(programmeRepository, p.id, 'director', today),
        listStudentAnalyses(programmeRepository, p.id, today),
        programmeRepository.listBank(p.id),
      ])
      if (journey) facts.topicsWithoutNotes += journey.days.filter((d) => d.dayNumber > journey.currentDay && d.dayNumber <= journey.currentDay + 7 && !d.hasNotes).length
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
