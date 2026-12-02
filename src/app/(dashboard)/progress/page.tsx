import Link from 'next/link'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { Board, DateCard, Figure, ModuleHeader, SectionTitle, card } from '@/components/app-shell/module-ui'
import { ProgressTabs } from '@/components/progress/progress-tabs'
import { GROUP_LOOK } from '@/components/subjects/look'
import { cn } from '@/lib/utils'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getJourney, percent } from '@/modules/mentorship/application/use-cases'
import { analyse } from '@/modules/mentorship/domain/analysis'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { getStudentBoard, joinedOn } from '@/modules/tasks/application/use-cases'
import { TASK_KIND_INFO, dateInIst, weekLabel } from '@/modules/tasks/domain/task'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { listSubjectCards } from '@/modules/subjects/application/use-cases'

/**
 * Progress: one student's results across the app, on one page — Smart Topics (days, attendance,
 * quick checks, exams), the weekly tasks and weekly exam scores, and subject quizzes by subject.
 * A teal, chart-led page: the numbers up top, the trend in the middle, the breakdown beside it.
 */
export default async function ProgressPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'progress:view')) return <NotInYourRole what="progress" />
  const me = session.user?.id ?? null
  const today = dateInIst(new Date())

  const [journey, weeks, subjects] = me
    ? await Promise.all([getJourney(programmeRepository, me, today), getStudentBoard(taskRepository, me, today, await joinedOn(taskRepository, me)), listSubjectCards(subjectRepository, { canManage: false, appUserId: me })])
    : [null, [], []]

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

  // Weekly exam scores, oldest first.
  const examScores = weeks
    .filter((w) => w.tag !== 'next')
    .flatMap((w) => {
      const c = w.cards.find((x) => TASK_KIND_INFO[x.task.kind].mode === 'exam')
      return c?.progress.score ? [{ label: weekLabel(w.week.startsOn).split(' – ')[0], pct: percent(c.progress.score.score, c.progress.score.total) }] : []
    })
    .slice(-8)
  const tasksDone = weeks.reduce((n, w) => n + w.done, 0)
  const tasksMissed = weeks.reduce((n, w) => n + w.cards.filter((c) => c.mark === 'missed').length, 0)
  const quizzed = subjects.filter((s) => s.bestAvg !== null).sort((a, b) => (b.bestAvg ?? 0) - (a.bestAvg ?? 0))
  const smartExams = (analysis?.exams ?? []).filter((e) => e.pct !== null)

  const side = (
    <>
      <div>
        <p className="text-base font-extrabold">Smart Topics</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Figure value={journey ? `${journey.readCount}/${PROGRAMME_DAYS}` : '–'} label="Days done" tone="teal" />
          <Figure value={analysis?.attendancePct != null ? `${Math.round(analysis.attendancePct)}%` : '–'} label="Attendance" tone="slate" />
          <Figure value={analysis?.quickCheckPct != null ? `${Math.round(analysis.quickCheckPct)}%` : '–'} label="Quick checks" tone="green" />
          <Figure value={analysis?.avgStudySeconds != null ? formatStudyTime(analysis.avgStudySeconds) : '–'} label="Avg. time" tone="amber" />
        </div>
        {smartExams.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {smartExams.slice(-4).map((e) => (
              <li key={e.dayNumber} className="flex items-center justify-between rounded-xl bg-[#F7F8FC] px-3 py-2 text-sm">
                <span className="font-semibold">{e.kind === 'mega' ? 'Mega exam' : e.kind === 'final' ? 'Final exam' : 'Exam'} · day {e.dayNumber}</span>
                <b className="tabular-nums">{Math.round(e.pct ?? 0)}%</b>
              </li>
            ))}
          </ul>
        )}
        <Link href="/smart-topics" className="mt-2 inline-block text-xs font-bold text-[#0a6f84] hover:underline">
          Open Smart Topics ›
        </Link>
      </div>
      <div>
        <p className="text-base font-extrabold">Weekly tasks</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Figure value={tasksDone} label="Done" tone="violet" />
          <Figure value={tasksMissed} label="Missed" tone="rose" />
        </div>
      </div>
    </>
  )

  const peak = 100
  return (
    <div>
      <ModuleHeader href="/progress" title="My progress" right={<DateCard date={new Date()} tone="teal" sub={analysis?.score != null ? `Overall ${Math.round(analysis.score)} / 100` : 'Results so far'} />} />
      <ProgressTabs active="mine" />
      <AgentNotes place="progress" label="Progress" permission="progress:view" />
      <Board side={side}>
        <section className={cn(card, 'p-5')}>
          <SectionTitle title="Weekly exam scores" right={examScores.length ? `Last ${examScores.length}` : undefined} />
          {examScores.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Your weekly exam scores will show here after your first exam.</p>
          ) : (
            <div className="flex h-48 items-end gap-2 sm:gap-3" role="img" aria-label={`Weekly exam scores: ${examScores.map((s) => `${s.label} ${s.pct}%`).join(', ')}`}>
              {examScores.map((s, i) => (
                <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="text-xs font-extrabold tabular-nums">{s.pct}%</span>
                  <div className={cn('w-full max-w-12 rounded-t-xl', i === examScores.length - 1 ? 'bg-[#0e8aa3]' : 'bg-[#BFE3EA]')} style={{ height: `${Math.max(6, (s.pct / peak) * 150)}px` }} />
                  <span className="text-[11px] font-semibold text-muted-foreground">{s.label}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={cn(card, 'p-5')}>
          <SectionTitle title="Subject quizzes" right={quizzed.length ? `${quizzed.length} subjects` : undefined} />
          {quizzed.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Take a quiz in <Link href="/subjects" className="font-bold text-[#0a6f84] hover:underline">Subjects</Link> to see your scores here.
            </p>
          ) : (
            <ul className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2">
              {quizzed.map((s) => (
                <li key={s.key}>
                  <Link href={`/subjects/${s.key}?tab=quizzes`} className="block">
                    <span className="flex items-center gap-2 text-sm">
                      <span className={cn('size-2.5 shrink-0 rounded-full', GROUP_LOOK[s.group].solid)} aria-hidden />
                      <span className="min-w-0 flex-1 truncate font-bold">{s.name}</span>
                      <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                        {s.taken}/{s.quizzes} · <b className="text-[#14153b]">{s.bestAvg}%</b>
                      </span>
                    </span>
                    <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-[#EEF0F5]">
                      <span className={cn('block h-full rounded-full', GROUP_LOOK[s.group].solid)} style={{ width: `${s.bestAvg ?? 0}%` }} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Board>
    </div>
  )
}
