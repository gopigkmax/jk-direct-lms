import type { ProgrammeRepository } from '@/modules/mentorship/application/ports'
import { getJourney, listProgrammes, listStudentAnalyses, percent, type SavedDay, type StudentAnalysis, type StudentStanding } from '@/modules/mentorship/application/use-cases'
import { analyse, type Analysis } from '@/modules/mentorship/domain/analysis'
import { classSummary, type ClassSummary } from '@/modules/mentorship/domain/class-summary'
import type { TaskRepository } from '@/modules/tasks/application/ports'
import { getStaffBoard, getStudentBoard, joinedOn, type StaffBoardWeek } from '@/modules/tasks/application/use-cases'
import { TASK_KIND_INFO, weekLabel } from '@/modules/tasks/domain/task'
import type { SubjectRepository } from '@/modules/subjects/application/ports'
import { listSubjectCards } from '@/modules/subjects/application/use-cases'
import type { SubjectGroup } from '@/modules/subjects/domain/subjects'

export interface ProgressRepos {
  programmes: ProgrammeRepository
  tasks: TaskRepository
  subjects: SubjectRepository
}

/** One student's results across the app: what My progress (and a student opened from the class) shows. */
export interface ProgressData {
  /** In a Smart Topics programme (even before day 1). */
  enrolled: boolean
  /** Smart Topics days finished; null when not enrolled. */
  readCount: number | null
  analysis: Analysis | null
  /** Points, place and streak, and the last saved days (Smart Topics). */
  standing?: StudentStanding
  log?: SavedDay[]
  /** Weekly exam scores, oldest first (the last 8). */
  examScores: { label: string; pct: number }[]
  tasksDone: number
  tasksMissed: number
  /** Subjects with at least one quiz taken, best first. */
  quizzed: { key: string; name: string; group: SubjectGroup; taken: number; quizzes: number; bestAvg: number | null }[]
}

export async function getStudentProgress(repos: ProgressRepos, appUserId: string, today: string): Promise<ProgressData> {
  const [journey, weeks, subjects] = await Promise.all([
    getJourney(repos.programmes, appUserId, today),
    joinedOn(repos.tasks, appUserId).then((joined) => getStudentBoard(repos.tasks, appUserId, today, joined)),
    listSubjectCards(repos.subjects, { canManage: false, appUserId }),
  ])

  const analysis =
    journey && journey.currentDay >= 1
      ? analyse({
          currentDay: journey.currentDay,
          days: journey.days.map((d) => {
            const log = journey.dayLog.find((l) => l.dayNumber === d.dayNumber)
            return { dayNumber: d.dayNumber, done: d.state === 'read', score: log?.score ?? null, total: log?.total ?? null, studySeconds: log?.studySeconds ?? null, notesSaved: log?.notesSaved ?? false }
          }),
          exams: journey.exams.map((e) => ({ dayNumber: e.slot.dayNumber, kind: e.slot.kind, state: e.state, attempt: e.attempt })),
        })
      : null

  const examScores = weeks
    .filter((w) => w.tag !== 'next')
    .flatMap((w) => {
      const c = w.cards.find((x) => TASK_KIND_INFO[x.task.kind].mode === 'exam')
      return c?.progress.score ? [{ label: weekLabel(w.week.startsOn).split(' – ')[0], pct: percent(c.progress.score.score, c.progress.score.total) }] : []
    })
    .slice(-8)

  return {
    enrolled: !!journey,
    readCount: journey?.readCount ?? null,
    analysis,
    standing: journey?.ranking.mine ? { points: journey.ranking.mine.points, rank: journey.ranking.mine.points > 0 ? journey.ranking.mine.rank : null, of: journey.ranking.total, streak: journey.streak } : undefined,
    log: journey?.dayLog.filter((d) => d.done).slice(0, 6),
    examScores,
    tasksDone: weeks.reduce((n, w) => n + w.done, 0),
    tasksMissed: weeks.reduce((n, w) => n + w.cards.filter((c) => c.mark === 'missed').length, 0),
    quizzed: subjects.filter((s) => s.bestAvg !== null).sort((a, b) => (b.bestAvg ?? 0) - (a.bestAvg ?? 0)),
  }
}

/** One student in the class list. */
export interface ClassStudentRow {
  id: string
  name: string
  /** Reached day 1 of Smart Topics. */
  begun: boolean
  analysis: Analysis | null
  /** This week's tasks handed in, of `tasksTotal`. */
  tasksDone: number
  tasksTotal: number
}

export interface ClassProgress {
  programme: { id: string; title: string } | null
  programmes: { id: string; title: string }[]
  summary: ClassSummary
  students: ClassStudentRow[]
  /** The programme's students with their full Smart Topics analysis. */
  analyses: StudentAnalysis[]
  /** The programme's topic titles by day number. */
  dayTitles: Record<number, string>
  /** Weekly tasks, past weeks and this one, oldest first. */
  weeks: StaffBoardWeek[]
}

/**
 * The whole class: the Smart Topics programme's figures and every student (from the programme and the
 * weekly tasks). `programmeId` picks a programme; otherwise the class's own — the published one with
 * the most students, as on People and the leaderboard.
 */
export async function getClassProgress(repos: ProgressRepos, today: string, programmeId?: string): Promise<ClassProgress> {
  const [programmes, tasks] = await Promise.all([listProgrammes(repos.programmes, { canManage: true }), getStaffBoard(repos.tasks, today)])
  const programme = programmes.find((p) => p.id === programmeId) ?? [...programmes].sort((a, b) => Number(b.published) - Number(a.published) || b.students - a.students)[0] ?? null
  const analyses: StudentAnalysis[] = programme ? await listStudentAnalyses(repos.programmes, programme.id, today) : []
  const dayTitles = Object.fromEntries((programme ? await repos.programmes.listDays(programme.id) : []).map((d) => [d.dayNumber, d.title]))
  const taskTotal = tasks.weeks.find((w) => w.tag === 'this')?.summaries.length ?? 0

  const byUser = new Map(analyses.map((a) => [a.appUserId, a]))
  const people = [...tasks.students.map((p) => ({ id: p.id, name: p.name?.trim() || p.email })), ...analyses.filter((a) => !tasks.students.some((p) => p.id === a.appUserId)).map((a) => ({ id: a.appUserId, name: a.name }))]
  const students = people
    .map((p) => {
      const an = byUser.get(p.id)?.analysis ?? null
      return { id: p.id, name: p.name, begun: !!an && an.elapsed > 0, analysis: an, tasksDone: tasks.thisWeekByStudent[p.id] ?? 0, tasksTotal: taskTotal }
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  return {
    programme: programme ? { id: programme.id, title: programme.title } : null,
    programmes: programmes.map((p) => ({ id: p.id, title: p.title })),
    summary: classSummary(analyses),
    students,
    analyses,
    dayTitles,
    weeks: tasks.weeks.filter((w) => w.tag !== 'next'),
  }
}
