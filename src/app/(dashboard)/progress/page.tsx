import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { CLASS_TABS, ClassView } from '@/components/progress/class-view'
import { ProgressHero } from '@/components/progress/progress-hero'
import { ProgressView } from '@/components/progress/progress-view'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'
import { getClassProgress, getStudentProgress, type ProgressRepos } from '@/modules/progress/application/student-progress'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { dateInIst } from '@/modules/tasks/domain/task'

const repos: ProgressRepos = { programmes: programmeRepository, tasks: taskRepository, monthly: monthlyExamRepository, subjects: subjectRepository }

/**
 * Progress. A student sees My progress: their own results across the app. Staff who may see the
 * class (progress:view-class) see Progress: the class in sections (`?tab=`); `?student=` opens one
 * student's results in the same layout a student sees, and `?p=` picks the Smart Topics programme.
 */
export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ student?: string; p?: string; tab?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'progress:view')) return <NotInYourRole what="progress" />
  const today = dateInIst(new Date())
  const notes = <AgentNotes place="progress" label="Progress" permission="progress:view" />

  if (sessionCan(session, 'progress:view-class')) {
    const { student, p, tab: asked } = await searchParams
    const tab = CLASS_TABS.find((t) => t.key === asked)?.key ?? 'average'
    const cls = await getClassProgress(repos, today, p)

    // One student, opened from the class list.
    const row = student ? cls.students.find((s) => s.id === student) : null
    if (row) {
      const data = await getStudentProgress(repos, row.id, today)
      return (
        <div>
          <ProgressHero title={row.name} back={{ href: `/progress?tab=students${p ? `&p=${encodeURIComponent(p)}` : ''}`, label: 'Students' }} />
          <ProgressView {...data} />
        </div>
      )
    }

    return (
      <div>
        <ProgressHero title="Class progress" tabs={{ active: 'mine', staff: true }} />
        {notes}
        <ClassView data={cls} today={today} tab={tab} />
      </div>
    )
  }

  const data = session.user ? await getStudentProgress(repos, session.user.id, today) : { enrolled: false, readCount: null, analysis: null, examScores: [], subjectExams: [], tasksDone: 0, tasksMissed: 0, quizzed: [] }
  return (
    <div>
      <ProgressHero title="My progress" tabs={{ active: 'mine' }} />
      {notes}
      <ProgressView {...data} />
    </div>
  )
}
