import { BookOpenText, CheckSquare, Exam, Lightning, Target } from '@phosphor-icons/react/dist/ssr'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { Board, Figure, ModuleHeader } from '@/components/app-shell/module-ui'
import { ProgressTabs } from '@/components/progress/progress-tabs'
import { Podium, RankList } from '@/components/progress/leaderboard'
import { getLeaderboard } from '@/modules/progress/application/leaderboard'
import { POINTS } from '@/modules/progress/domain/points'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { dateInIst } from '@/modules/tasks/domain/task'

/**
 * The class leaderboard: points for Smart Topics days, quick checks and exams, and for weekly tasks
 * and weekly exams (see modules/progress/domain/points). The top three on a podium, then everyone;
 * the side panel has your own points and how points are earned.
 */
export default async function LeaderboardPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'progress:view')) return <NotInYourRole what="progress" />
  const meId = session.user?.id ?? null
  const rows = await getLeaderboard({ programmes: programmeRepository, tasks: taskRepository }, dateInIst(new Date()))
  const mine = meId ? (rows.find((r) => r.id === meId) ?? null) : null
  const above = mine ? rows.filter((r) => r.total > mine.total).at(-1) : undefined

  const earn = [
    { icon: BookOpenText, label: 'Finish a Smart Topics day', pts: `+${POINTS.day}` },
    { icon: Target, label: 'Quick-check accuracy, per day', pts: `up to +${POINTS.quickCheck}` },
    { icon: Exam, label: 'Smart Topics exam, by score', pts: `up to +${POINTS.exam}` },
    { icon: Lightning, label: 'Mega or final exam', pts: `up to +${POINTS.bigExam}` },
    { icon: CheckSquare, label: `Task on time (late +${POINTS.lateTask})`, pts: `+${POINTS.task}` },
    { icon: Exam, label: 'Weekly exam, by score', pts: `up to +${POINTS.taskExam}` },
  ]

  const side = (
    <>
      {mine && (
        <div>
          <p className="text-base font-extrabold">Your points</p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <Figure value={mine.total} label="Points" tone="teal" />
            <Figure value={`#${mine.rank}`} label={`of ${rows.length}`} tone="gold" />
            <Figure value={mine.smart} label="Smart Topics" tone="slate" />
            <Figure value={mine.tasks} label="Tasks" tone="violet" />
          </div>
          <p className="mt-2.5 rounded-xl bg-[#F7F8FB] px-3 py-2 text-sm font-semibold text-[#3b4057]">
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
        <p className="text-base font-extrabold">How to earn points</p>
        <ul className="mt-2 space-y-1">
          {earn.map((e) => (
            <li key={e.label} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F4F7] text-[#0a6f84]">
                <e.icon weight="duotone" className="size-[18px]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1 text-sm font-semibold">{e.label}</span>
              <span className="shrink-0 text-xs font-extrabold text-[#0a6f84] tabular-nums">{e.pts}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  )

  const anyPoints = rows.some((r) => r.total > 0)
  return (
    <div>
      <ModuleHeader href="/progress" title="Leaderboard" />
      <ProgressTabs active="leaderboard" />
      <AgentNotes place="leaderboard" label="Leaderboard" permission="progress:view" />
      <Board side={side}>
        {!anyPoints ? (
          <section className="rounded-2xl bg-white p-8 text-center shadow-[0_0_0_1px_#e6e8f0]">
            <p className="text-lg font-extrabold">No points yet</p>
            <p className="mt-1 text-sm text-[#5f6178]">The board fills up as students finish Smart Topics days and hand in tasks.</p>
          </section>
        ) : (
          <>
            <Podium rows={rows} meId={meId} />
            <RankList rows={rows} meId={meId} />
          </>
        )}
      </Board>
    </div>
  )
}
