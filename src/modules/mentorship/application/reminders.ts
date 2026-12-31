import type { ProgrammeRepository } from './ports'
import { getDirectorJourney, getJourney, listProgrammes, listStudentAnalyses, type Journey } from './use-cases'
import { classSummary } from '../domain/class-summary'

/**
 * Smart Topics reminders: what needs doing, most urgent first. Shown app-wide in the notifications
 * bell (not on the board), so every link is a full address that opens the right screen from anywhere.
 */
export interface Reminder {
  /** Stable while the reminder means the same thing; a changed count makes it new again (unseen). */
  id: string
  href: string
  title: string
  sub: string
  tone: 'blue' | 'rose' | 'gold'
  /** What it is about: picks the icon. */
  kind: 'notes' | 'students' | 'exam' | 'revise' | 'missed' | 'streak'
}

const examName = (kind: string) => (kind === 'mega' ? 'Mega exam' : kind === 'final' ? 'Final exam' : 'Exam')
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const opensOn = (date: string) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

/**
 * A director's reminders for one programme. Notes and exam questions are set up in the programme's
 * Configure screen, so that is where they lead. `prefix` names the programme when there are several.
 */
export function directorReminders(journey: Journey, needsAttention: number, prefix = ''): Reminder[] {
  const id = journey.programme.id
  const configure = `/smart-topics/${id}/configure`
  const out: Reminder[] = []
  const upcoming = journey.days.filter((d) => d.dayNumber > journey.currentDay && d.dayNumber <= journey.currentDay + 7 && !d.hasNotes).length
  if (upcoming) out.push({ id: `notes:${id}:${upcoming}`, kind: 'notes', href: configure, title: `${prefix}${upcoming} of the next 7 days have no notes`, sub: 'Upload them before they open', tone: 'rose' })
  if (needsAttention) out.push({ id: `students:${id}:${needsAttention}`, kind: 'students', href: `${configure}?tab=students`, title: `${prefix}${plural(needsAttention, 'student needs', 'students need')} attention`, sub: 'Missed 3+ of the last 7 days', tone: 'gold' })
  const next = journey.next
  if (next) {
    const opens = `${next.state === 'locked' ? 'opens' : 'opened'} ${opensOn(next.opensOn)}`
    out.push({
      id: `exam:${next.examId}:${next.questionCount}`,
      kind: 'exam',
      href: `/smart-topics/${id}/exam/${next.examId}?from=configure`,
      title: `${prefix}${examName(next.slot.kind)} after day ${next.slot.dayNumber}`,
      sub: next.questionCount === 0 ? `No questions yet · ${opens}` : `${plural(next.questionCount, 'question', 'questions')} ready · ${opens}`,
      tone: next.questionCount === 0 ? 'rose' : 'blue',
    })
  }
  return out
}

/** A student's reminders, from their own journey. */
export function studentReminders(journey: Journey): Reminder[] {
  const { exams, revisionCount, streak, currentDay, links } = journey
  const out: Reminder[] = []
  // An exam nobody has put questions in yet cannot be taken: say nothing until it can.
  const openExam = exams.find((e) => e.state === 'open' && e.questionCount > 0)
  // Only one still to come: `journey.next` can be that same empty exam, whose opening day has passed.
  const next = journey.next?.state === 'locked' ? journey.next : exams.find((e) => e.state === 'locked')
  if (openExam) {
    out.push({ id: `exam-open:${openExam.examId}`, kind: 'exam', href: `${links.examBase}/${openExam.examId}`, title: `${examName(openExam.slot.kind)} is open`, sub: `${plural(openExam.daysLeft, 'day', 'days')} left to take it`, tone: 'gold' })
  } else if (next) {
    const covered = journey.days.filter((d) => d.dayNumber >= next.slot.coversFrom && d.dayNumber <= next.slot.coversTo)
    const read = covered.filter((d) => d.state === 'read').length
    out.push({ id: `exam-next:${next.examId}`, kind: 'exam', href: '/smart-topics#plan', title: `${examName(next.slot.kind)} after day ${next.slot.dayNumber}`, sub: `Opens ${opensOn(next.opensOn)} · ${read} of ${covered.length} days read`, tone: 'blue' })
  }
  if (revisionCount > 0) out.push({ id: `revise:${revisionCount}`, kind: 'revise', href: '/smart-topics#revise', title: `Revise ${plural(revisionCount, 'missed question', 'missed questions')}`, sub: 'A minute now makes them stick', tone: 'rose' })
  const missed = journey.days.filter((d) => d.state === 'behind')
  if (missed[0]) out.push({ id: `missed:${missed.length}:${missed[0].dayNumber}`, kind: 'missed', href: `${links.dayBase}/${missed[0].dayNumber}`, title: `${plural(missed.length, 'missed day', 'missed days')} · catch up day ${missed[0].dayNumber}`, sub: missed[0].title ?? 'Finish it any time', tone: 'rose' })
  if (currentDay >= 1 && !journey.doneToday && streak > 0) {
    const day = journey.today ?? journey.days[Math.min(currentDay, journey.days.length) - 1]
    out.push({ id: `streak:${currentDay}`, kind: 'streak', href: day ? `${links.dayBase}/${day.dayNumber}` : '/smart-topics#plan', title: `Keep your ${streak}-day streak`, sub: 'Finish today’s topic', tone: 'gold' })
  }
  return out
}

/** Everything one person should be reminded of right now. Directors get every programme they run. */
export async function getReminders(repo: ProgrammeRepository, who: { appUserId: string | null; canManage: boolean }, today: string): Promise<Reminder[]> {
  if (who.canManage) {
    const programmes = await listProgrammes(repo, { canManage: true })
    const per = await Promise.all(
      programmes.map(async (p) => {
        const [journey, students] = await Promise.all([getDirectorJourney(repo, p.id, who.appUserId ?? 'director', today), listStudentAnalyses(repo, p.id, today)])
        if (!journey) return []
        return directorReminders(journey, classSummary(students).needsAttention, programmes.length > 1 ? `${p.title}: ` : '')
      }),
    )
    return per.flat()
  }
  if (!who.appUserId) return []
  const journey = await getJourney(repo, who.appUserId, today)
  return journey ? studentReminders(journey) : []
}
