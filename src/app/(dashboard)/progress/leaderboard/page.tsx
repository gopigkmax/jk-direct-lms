import { BookOpenText, CheckSquare, Exam, Lightning, Medal, Target, XCircle } from '@phosphor-icons/react/dist/ssr'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { Board, Figure } from '@/components/app-shell/module-ui'
import { ProgressHero } from '@/components/progress/progress-hero'
import { TopList } from '@/components/progress/leaderboard'
import { SmartRanking } from '@/components/progress/smart-ranking'
import { listStudentAnalyses } from '@/modules/mentorship/application/use-cases'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'
import { getLeaderboard } from '@/modules/progress/application/leaderboard'
import { POINTS } from '@/modules/progress/domain/points'
import { PASS_POINTS, RIGHT_POINTS, SPEED_BONUS_BY_RANK, WRONG_PENALTY } from '@/modules/mentorship/domain/gamification'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { dateInIst } from '@/modules/tasks/domain/task'

/**
 * The class leaderboard: points for Smart Topics days, quick checks and exams, and for weekly tasks
 * and weekly exams (see modules/progress/domain/points). Kept short: the top three, and your own row
 * if you are further down; the side panel has your own points and how points are earned.
 */
export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'progress:view')) return <NotInYourRole what="progress" />
  // `?p=` (staff): the full Smart Topics ranking of one programme.
  const { p } = await searchParams
  if (p && sessionCan(session, 'progress:view-class')) {
    const students = await listStudentAnalyses(programmeRepository, p, todayInAppZone())
    return (
      <div>
        <ProgressHero title="Smart Topics ranking" tabs={{ active: 'leaderboard', staff: true }} />
        <AgentNotes place="leaderboard" label="Leaderboard" permission="progress:view" />
        <SmartRanking students={students} />
      </div>
    )
  }
  const meId = session.user?.id ?? null
  const rows = await getLeaderboard({ programmes: programmeRepository, tasks: taskRepository }, dateInIst(new Date()))
  const mine = meId ? (rows.find((r) => r.id === meId) ?? null) : null
  const above = mine ? rows.filter((r) => r.total > mine.total).at(-1) : undefined

  const earn = [
    { icon: BookOpenText, label: 'Smart Topics day saved', pts: `+${PASS_POINTS}` },
    { icon: Target, label: 'Right answer', pts: `+${RIGHT_POINTS}` },
    { icon: XCircle, label: 'Wrong answer', pts: `−${WRONG_PENALTY}` },
    { icon: Medal, label: 'Gold · silver · bronze', pts: SPEED_BONUS_BY_RANK.map((p) => `+${p}`).join(' · ') },
    { icon: Exam, label: 'Smart Topics exam', pts: `up to +${POINTS.exam}` },
    { icon: Lightning, label: 'Mega or final exam', pts: `up to +${POINTS.bigExam}` },
    { icon: CheckSquare, label: `Task on time (late +${POINTS.lateTask})`, pts: `+${POINTS.task}` },
    { icon: Exam, label: 'Weekly exam', pts: `up to +${POINTS.taskExam}` },
  ]

  const side = (
    <>
      {mine && (
        <div>
          <p className="text-base font-semibold">Your points</p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <Figure value={mine.total} label="Points" tone="indigo" />
            <Figure value={`#${mine.rank}`} label={`of ${rows.length}`} tone="gold" />
            <Figure value={mine.smart} label="Smart Topics" tone="slate" />
            <Figure value={mine.tasks} label="Tasks" tone="violet" />
          </div>
          <p className="mt-2.5 rounded-xl bg-[#f4f8f6] px-3 py-2 text-sm font-semibold text-[#33443e]">
            {above ? (
              <>
                <b className="tabular-nums">{above.total - mine.total + 1}</b> points to pass {above.name}
              </>
            ) : mine.total > 0 ? (
              'You are at the top. Keep it up!'
            ) : (
              'Finish a day or a task to get on the board.'
            )}
          </p>
        </div>
      )}
      <div>
        <p className="text-base font-semibold">How to earn points</p>
        <ul className="mt-2 grid grid-cols-2 gap-1.5">
          {earn.map((e) => (
            <li key={e.label} className="flex items-start gap-2 rounded-xl bg-[#f4f8f6] px-2.5 py-1.5">
              <e.icon weight="duotone" className="mt-0.5 size-4 shrink-0 text-[#0b7a55]" aria-hidden />
              <span className="min-w-0">
                <span className="block text-[12px] leading-snug font-semibold text-[#33443e]">{e.label}</span>
                <span className="block text-xs font-semibold text-[#0b7a55] tabular-nums">{e.pts}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </>
  )

  const anyPoints = rows.some((r) => r.total > 0)
  return (
    <div>
      <ProgressHero title="Leaderboard" tabs={{ active: 'leaderboard', staff: sessionCan(session, 'progress:view-class') }} />
      <AgentNotes place="leaderboard" label="Leaderboard" permission="progress:view" />
      <Board side={side}>
        {!anyPoints ? (
          <section className="rounded-3xl bg-surface p-6 text-center shadow-soft">
            <p className="text-lg font-semibold">No points yet</p>
            <p className="mt-1 text-sm text-[#5a6b65]">The board fills up as students finish Smart Topics days and hand in tasks.</p>
          </section>
        ) : (
          <TopList rows={rows} meId={meId} />
        )}
      </Board>
    </div>
  )
}
