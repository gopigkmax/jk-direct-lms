import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { Board, DateCard, Figure, ModuleHeader } from '@/components/app-shell/module-ui'
import { ClassStudents, type StudentRow } from '@/components/home/class-students'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { listProgrammes, listStudentAnalyses } from '@/modules/mentorship/application/use-cases'
import { classSummary } from '@/modules/mentorship/domain/class-summary'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { getStaffBoard } from '@/modules/tasks/application/use-cases'
import { dateInIst } from '@/modules/tasks/domain/task'

/** The programme the class is in (the published one with the most students), and how each student is doing on it. */
async function classProgramme(today: string) {
  const programmes = await listProgrammes(programmeRepository, { canManage: true })
  const programme = [...programmes].sort((a, b) => Number(b.published) - Number(a.published) || b.students - a.students)[0] ?? null
  return { programme, analyses: programme ? await listStudentAnalyses(programmeRepository, programme.id, today) : [] }
}

/**
 * People: the class, one row per student — did they log today's Smart Topic, how many of this week's
 * tasks they handed in, and how they are doing — with filters for who is behind, and the class's
 * figures beside it. A blue, list-led page (the director's register).
 */
export default async function PeoplePage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'people:view')) return <NotInYourRole what="students" />
  const today = dateInIst(new Date())
  const [tasks, { programme, analyses }] = await Promise.all([getStaffBoard(taskRepository, today), classProgramme(today)])
  const week = tasks.weeks.find((w) => w.tag === 'this')
  const taskCount = week?.total ?? 0
  const cls = classSummary(analyses)

  const byUser = new Map(analyses.map((x) => [x.appUserId, x]))
  const people = [
    ...tasks.students.map((p) => ({ id: p.id, name: p.name?.trim() || p.email })),
    ...analyses.filter((x) => !tasks.students.some((p) => p.id === x.appUserId)).map((x) => ({ id: x.appUserId, name: x.name })),
  ]
  const rows: StudentRow[] = people
    .map((p) => {
      const an = byUser.get(p.id)?.analysis
      const begun = !!an && an.elapsed > 0
      return {
        id: p.id,
        name: p.name,
        topic: !begun ? ('none' as const) : an.recent.at(-1)?.mark === 'done' ? ('done' as const) : ('pending' as const),
        attendancePct: begun ? an.attendancePct : null,
        score: begun ? an.score : null,
        band: begun ? an.band : null,
        tasksDone: tasks.thisWeekByStudent[p.id] ?? 0,
        tasksTotal: taskCount,
      }
    })
    .sort((x, y) => x.name.localeCompare(y.name))
  const weekComplete = taskCount ? rows.filter((r) => r.tasksDone >= taskCount).length : 0

  const side = (
    <>
      <div>
        <p className="text-base font-semibold">Today</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Figure value={`${cls.doneToday}/${cls.started}`} label="Logged topic" tone="blue" />
          <Figure value={`${weekComplete}/${rows.length}`} label="All tasks in" tone="violet" />
        </div>
      </div>
      <div>
        <p className="text-base font-semibold">The class</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Figure value={rows.length} label="Students" tone="slate" />
          <Figure value={cls.regular} label="Regular" tone="green" />
          <Figure value={cls.avgAttendance !== null ? `${cls.avgAttendance}%` : '–'} label="Attendance" tone="teal" />
          <Figure value={cls.needsAttention} label="Need attention" tone="rose" />
        </div>
      </div>
    </>
  )

  return (
    <div>
      <ModuleHeader href="/people" title="Students" right={<DateCard date={new Date()} tone="blue" sub={programme ? programme.title : `${rows.length} students`} />} />
      <AgentNotes place="people" label="People" permission="people:view" />
      <Board side={side}>
        <ClassStudents rows={rows} />
      </Board>
    </div>
  )
}
