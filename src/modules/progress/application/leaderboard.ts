import type { ProgrammeRepository } from '@/modules/mentorship/application/ports'
import { listProgrammes, listStudentAnalyses } from '@/modules/mentorship/application/use-cases'
import type { TaskRepository } from '@/modules/tasks/application/ports'
import { getTaskTallies } from '@/modules/tasks/application/use-cases'
import { rankByPoints, type PointsInput, type PointsRow } from '../domain/points'

/**
 * The class leaderboard: every student, from the weekly tasks and the class's Smart Topics programme
 * (the published one with the most students), ranked by points (see domain/points).
 */
export async function getLeaderboard(repos: { programmes: ProgrammeRepository; tasks: TaskRepository }, today: string): Promise<PointsRow[]> {
  const [programmes, tasks] = await Promise.all([listProgrammes(repos.programmes, { canManage: true }), getTaskTallies(repos.tasks, today)])
  const programme = [...programmes].sort((a, b) => Number(b.published) - Number(a.published) || b.students - a.students)[0] ?? null
  const analyses = programme ? await listStudentAnalyses(repos.programmes, programme.id, today) : []

  const people = new Map<string, PointsInput>()
  for (const s of tasks.students) people.set(s.id, { id: s.id, name: s.name?.trim() || s.email, smart: null, tasks: tasks.tallies[s.id] ?? null })
  for (const a of analyses) {
    const smart = {
      daysDone: a.analysis.attended,
      quickCheckPct: a.analysis.quickCheckPct,
      exams: a.analysis.exams.map((e) => ({ kind: e.kind, pct: e.pct })),
    }
    const known = people.get(a.appUserId)
    people.set(a.appUserId, known ? { ...known, smart } : { id: a.appUserId, name: a.name, smart, tasks: null })
  }
  return rankByPoints([...people.values()])
}
