import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Megaphone, Sparkle } from '@phosphor-icons/react/dist/ssr'
import { StickerIcon } from '@/components/sticker-icon'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { BlockHead, Greeting, SmartTopicsBlock, SmartTopicsWaiting, WeeklyTasksBlock, partOfDay, type SmartTopicsSummary, type TaskTileData } from '@/components/home/home-blocks'
import { LiveDesk, type DeskStory } from '@/components/home/live-desk'
import { ExamUpdates, type NextExamView, type PscItem } from '@/components/home/exam-updates'
import { ACCENT } from '@/components/tasks/task-bits'
import { TaskArt } from '@/components/tasks/task-art'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getJourney, listProgrammes, listStudentAnalyses, percent, type Journey } from '@/modules/mentorship/application/use-cases'
import { analyse } from '@/modules/mentorship/domain/analysis'
import { classSummary } from '@/modules/mentorship/domain/class-summary'
import { ClassSmartTopics } from '@/components/home/class-smart-topics'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { getStaffBoard, getStudentBoard, joinedOn, type StudentBoardWeek } from '@/modules/tasks/application/use-cases'
import { TASK_KIND_INFO, dateInIst, weekLabel } from '@/modules/tasks/domain/task'
import { updatesRepository } from '@/modules/updates/infrastructure/prisma-updates-repository'
import { getHomeUpdates } from '@/modules/updates/application/use-cases'
import { age, daysUntil, nextExam } from '@/modules/updates/domain/updates'

const IST = 'Asia/Kolkata'
const fmt = (date: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

/**
 * Home. Students: a greeting, Smart Topics (today's topic and how they are doing), the week's tasks,
 * the exam updates (PSC news + the next exam) and the live desk of current affairs. Staff get the same
 * news and exam boxes, with the class's week and shortcuts in place of personal progress.
 * Phones stack it all; wide screens put study on the left, exam updates on the right and the desk across.
 */
export default async function HomePage() {
  const session = await getAccessSession()
  if (!session) return null
  const now = new Date()
  const today = dateInIst(now)
  const name = (session.user?.name ?? session.email ?? 'there').split(/[ @]/)[0]
  const dateLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone: IST }).format(now).replace(',', ' ·')
  const isStaff = sessionCan(session, 'task:manage') || sessionCan(session, 'smart-topic:manage') || sessionCan(session, 'update:manage')

  const updates = await getHomeUpdates(updatesRepository, today)
  const psc: PscItem[] = updates.psc.map((n) => ({ id: n.id, category: n.category, title: n.title, summary: n.summary, link: n.link, age: age(n.publishedAt, now) }))
  const desk: DeskStory[] = updates.affairs.map((n) => ({ id: n.id, category: n.category, title: n.title, summary: n.summary, link: n.link, age: age(n.publishedAt, now) }))
  const upcoming = nextExam(updates.exams, today)
  const exam: NextExamView | null = upcoming
    ? {
        title: upcoming.title,
        place: upcoming.place,
        note: upcoming.note,
        month: fmt(upcoming.examOn, { month: 'short' }).toUpperCase(),
        day: fmt(upcoming.examOn, { day: 'numeric' }),
        weekday: fmt(upcoming.examOn, { weekday: 'short' }).toUpperCase(),
        daysLeft: daysUntil(today, upcoming.examOn),
      }
    : null

  const notes = <AgentNotes place="dashboard" label="Home" />
  const layout = (left: React.ReactNode, streak: number | null) => (
    <div className="space-y-6 sm:space-y-7">
      <Greeting name={name} dateLabel={dateLabel} part={partOfDay(now)} streak={streak} />
      {notes}
      <div className="grid gap-6 lg:grid-cols-3 lg:gap-7">
        <div className="order-1 space-y-6 lg:col-span-2">{left}</div>
        <div className="order-3 lg:order-2">
          <div className="lg:sticky lg:top-[calc(var(--view-as-h,0px)+1.5rem)]">
            <ExamUpdates items={psc} exam={exam} />
          </div>
        </div>
        <div className="order-2 lg:order-3 lg:col-span-3">
          <LiveDesk stories={desk} />
        </div>
      </div>
    </div>
  )

  if (isStaff) return layout(await StaffLeft({ today }), null)

  const me = session.user?.id
  if (!me) return layout(<SmartTopicsWaiting />, null)
  const [journey, board] = await Promise.all([getJourney(programmeRepository, me, today), getStudentBoard(taskRepository, me, today, await joinedOn(taskRepository, me))])
  const smart = journey && journey.currentDay >= 1 ? summarise(journey) : null
  const week = board.find((w) => w.tag === 'this') ?? null
  return layout(
    <>
      {smart ? <SmartTopicsBlock s={smart} /> : <SmartTopicsWaiting />}
      {week && <WeeklyTasksBlock tasks={taskTiles(week, today)} done={week.done} weekLabel={weekLabel(week.week.startsOn)} />}
    </>,
    journey?.streak ?? null,
  )
}

/** Smart Topics for the home tiles, from the same journey the Smart Topics page shows. */
function summarise(j: Journey): SmartTopicsSummary {
  const dayNumber = j.today?.dayNumber ?? Math.min(j.currentDay, PROGRAMME_DAYS)
  const day = j.days[dayNumber - 1]
  const a = analyse({
    currentDay: j.currentDay,
    days: j.days.map((d) => {
      const log = j.dayLog.find((l) => l.dayNumber === d.dayNumber)
      return { dayNumber: d.dayNumber, done: d.state === 'read', score: log?.score ?? null, total: log?.total ?? null, studySeconds: log?.studySeconds ?? null, notesSaved: log?.notesSaved ?? false }
    }),
    exams: j.exams.map((e) => ({ dayNumber: e.slot.dayNumber, kind: e.slot.kind, state: e.state, attempt: e.attempt })),
  })
  return {
    dayNumber,
    title: day?.title ?? null,
    href: `${j.links.dayBase}/${dayNumber}`,
    done: j.readCount,
    missed: a.missed,
    accuracy: a.quickCheckPct !== null ? Math.round(a.quickCheckPct) : null,
    examTrend: a.exams.flatMap((e) => (e.pct !== null ? [Math.round(e.pct)] : [])),
    streak: j.streak,
    rank: j.ranking.mine && j.ranking.mine.points > 0 ? j.ranking.mine.rank : null,
    doneToday: j.doneToday,
  }
}

/** The week's four tasks as home tiles, each with one short line. */
function taskTiles(w: StudentBoardWeek, today: string): TaskTileData[] {
  return w.cards.map(({ task, progress, mark }) => {
    const isExam = TASK_KIND_INFO[task.kind].mode === 'exam'
    const weekday = fmt(isExam ? task.opensOn : task.dueOn, { weekday: 'long' })
    let sub: string
    if (mark === 'done') sub = progress.score ? `${percent(progress.score.score, progress.score.total)}%` : progress.status === 'done' ? 'checked' : 'sent'
    else if (mark === 'missed') sub = 'missed'
    else if (progress.status === 'redo') sub = 'redo'
    else if (progress.status === 'in_progress') sub = 'in progress'
    else if (task.dueOn === today) sub = isExam ? 'today' : 'due today'
    else sub = isExam ? weekday : `due ${weekday.slice(0, 3)}`
    return { id: task.id, kind: task.kind, mark, sub, urgent: mark === 'open' && task.dueOn === today }
  })
}

/** Staff: the class's week at a glance, Smart Topics, and shortcuts. */
async function StaffLeft({ today }: { today: string }) {
  const [board, programmes] = await Promise.all([getStaffBoard(taskRepository, today), listProgrammes(programmeRepository, { canManage: true })])
  const week = board.weeks.find((w) => w.tag === 'this')
  const toCheck = week?.summaries.reduce((n, s) => n + s.toCheck, 0) ?? 0
  // The programme the class is in: the published one with the most students.
  const programme = [...programmes].sort((a, b) => Number(b.published) - Number(a.published) || b.students - a.students)[0] ?? null
  const classView = programme ? classSummary(await listStudentAnalyses(programmeRepository, programme.id, today)) : null
  return (
    <>
      {programme && classView ? (
        <ClassSmartTopics title={programme.title} href={`/smart-topics?p=${programme.id}`} s={classView} />
      ) : (
        <section>
          <BlockHead title="Smart Topics" href="/smart-topics" note="Open" />
          <Link href="/smart-topics" className="relative flex items-center gap-4 overflow-hidden rounded-[22px] bg-[#14153b] p-4 text-white sm:p-5">
            <StickerIcon icon={Sparkle} tone="gold" className="relative size-12" />
            <span className="relative min-w-0 flex-1">
              <span className="serif block truncate text-xl font-semibold">No programme yet</span>
              <span className="block text-xs text-white/65">Create the first programme in Smart Topics</span>
            </span>
            <ArrowRight className="relative size-5 shrink-0 text-[#f2b705]" aria-hidden />
          </Link>
        </section>
      )}

      {week && (
        <section>
          <BlockHead title="This week's tasks" href="/tasks" note={toCheck ? `${toCheck} to check` : 'Open'} />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            {week.summaries.map((s) => {
              const a = ACCENT[s.task.kind]
              const pct = s.students ? Math.round((s.handedIn / s.students) * 100) : 0
              return (
                <Link key={s.task.id} href={`/tasks/${s.task.id}`} className="rounded-[22px] bg-white p-3.5 shadow-[0_1px_3px_rgba(20,21,59,0.06)] ring-1 ring-[#ece6d6] transition hover:ring-[#14153b]/25">
                  <span className="flex items-center justify-between">
                    <span className="block">
                      <TaskArt kind={s.task.kind} className="size-11 drop-shadow-[0_3px_4px_rgba(20,21,59,0.12)]" />
                    </span>
                    {s.toCheck > 0 && <span className="rounded-full bg-[#f2b705]/35 px-2 py-0.5 text-[10.5px] font-extrabold text-[#6b4f00]">{s.toCheck} to check</span>}
                  </span>
                  <span className="mt-2.5 block text-[13px] font-bold">{s.task.kind === 'current_affairs' ? 'Current affairs' : s.task.kind === 'vocabulary' ? 'Vocabulary' : s.task.title}</span>
                  <span className="block text-lg leading-tight font-extrabold">
                    {s.handedIn}
                    <span className="text-sm font-semibold text-muted-foreground">/{s.students}</span>
                  </span>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                    <span className={cn('block h-full rounded-full', a.bar)} style={{ width: `${pct}%` }} />
                  </span>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      <section className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <Link href="/updates" className="flex items-center gap-3 rounded-[22px] bg-white p-3.5 ring-1 ring-[#ece6d6] transition hover:ring-[#14153b]/25">
          <StickerIcon icon={Megaphone} tone="amber" className="size-11" />
          <span className="text-sm font-bold">Post an update</span>
        </Link>
        <Link href="/tasks" className="flex items-center gap-3 rounded-[22px] bg-white p-3.5 ring-1 ring-[#ece6d6] transition hover:ring-[#14153b]/25">
          <TaskArt kind="exam" className="size-11 drop-shadow-[0_3px_4px_rgba(20,21,59,0.12)]" />
          <span className="text-sm font-bold">Check papers</span>
        </Link>
      </section>
    </>
  )
}
