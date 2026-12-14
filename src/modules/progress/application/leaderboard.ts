import type { ProgrammeRepository } from '@/modules/mentorship/application/ports'
import { getProgrammeStandings, listProgrammes, listStudentAnalyses } from '@/modules/mentorship/application/use-cases'
import type { TaskRepository } from '@/modules/tasks/application/ports'
import { getTaskTallies } from '@/modules/tasks/application/use-cases'
import { rankByPoints, withMoves, type PointsInput, type PointsRow } from '../domain/points'

type Repos = { programmes: ProgrammeRepository; tasks: TaskRepository }

async function boardFor(repos: Repos, today: string, before?: string): Promise<PointsRow[]> {
  const [programmes, tasks] = await Promise.all([listProgrammes(repos.programmes, { canManage: true }), getTaskTallies(repos.tasks, today, before)])
  const programme = [...programmes].sort((a, b) => Number(b.published) - Number(a.published) || b.students - a.students)[0] ?? null
  const [analyses, standings] = programme
    ? await Promise.all([listStudentAnalyses(repos.programmes, programme.id, today, before), getProgrammeStandings(repos.programmes, programme.id, today, before)])
    : [[], new Map()]

  const people = new Map<string, PointsInput>()
  for (const s of tasks.students) people.set(s.id, { id: s.id, name: s.name?.trim() || s.email, smart: null, tasks: tasks.tallies[s.id] ?? null })
  for (const a of analyses) {
    const standing = standings.get(a.appUserId)
    const smart = {
      daysDone: a.analysis.attended,
      dayPoints: standing?.points ?? 0,
      streak: standing?.streak ?? 0,
      exams: a.analysis.exams.map((e) => ({ kind: e.kind, pct: e.pct })),
    }
    const known = people.get(a.appUserId)
    people.set(a.appUserId, known ? { ...known, smart } : { id: a.appUserId, name: a.name, smart, tasks: null })
  }
  return rankByPoints([...people.values()])
}

/**
 * The class leaderboard: every student, from the weekly tasks and the class's Smart Topics programme
 * (the published one with the most students), ranked by points (see domain/points). Smart Topics days
 * count with the programme's own points (right/wrong answers and speed medals) over the whole programme.
 */
export async function getLeaderboard(repos: Repos, today: string): Promise<PointsRow[]> {
  const now = await boardFor(repos, today)
  // Where everyone stood at the end of yesterday, for the up and down arrows.
  return withMoves(now, await boardFor(repos, today, today))
}
