import { ArrowRight } from 'lucide-react'
import { CalendarCheck, CheckCircle, ClipboardText, Fire, Megaphone, Sparkle } from '@phosphor-icons/react/dist/ssr'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { Hero, HeroAction, MetaChip, MoreLink, RingFigures, SHORT_NAME, SectionHead, TaskCard, TopBar, card, partOfDay, type GreetChip, type RingFigure } from '@/components/home/home-blocks'
import { cn } from '@/lib/utils'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { after } from 'next/server'
import { NewsCarousel, type CarouselStory } from '@/components/home/news-carousel'
import { LiveRefresh } from '@/components/home/live-refresh'
import { NextExamCard, type NextExamView } from '@/components/home/exam-updates'
import { gatherNews } from '@/modules/updates/application/gather'
import { gatherDeps } from '@/modules/updates/infrastructure/news-sources'
import { syncExamProgramme } from '@/modules/updates/application/exam-programme'
import { programmeDeps } from '@/modules/updates/infrastructure/psc-exam-programme'
import type { NewsItemEntity } from '@/modules/updates/domain/updates'
import { StatsChart, type ChartSeries } from '@/components/home/stats-chart'
import { ClassStudents, type StudentRow } from '@/components/home/class-students'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getJourney, listProgrammes, listStudentAnalyses, percent, type Journey } from '@/modules/mentorship/application/use-cases'
import { analyse, type Analysis } from '@/modules/mentorship/domain/analysis'
import { classSummary } from '@/modules/mentorship/domain/class-summary'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { getStaffBoard, getStudentBoard, joinedOn, type StudentBoardWeek } from '@/modules/tasks/application/use-cases'
import { TASK_KIND_INFO, addDays, dateInIst, weekLabel } from '@/modules/tasks/domain/task'
import { updatesRepository } from '@/modules/updates/infrastructure/prisma-updates-repository'
import { getHomeUpdates } from '@/modules/updates/application/use-cases'
import { age, daysUntil, nextExam } from '@/modules/updates/domain/updates'

const fmt = (date: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
const COLORS = {
  blue: '#2757b8',
  violet: '#6a46c8',
  green: '#16825d',
  orange: '#e0531c',
  gold: '#d98a00',
}

/** Optional backdrop photos for the two news boxes; drop a licensed photo at this path to use it. */
const NEWS_PHOTOS = {
  psc: '/home/psc-exam.jpg',
  affairs: '/home/current-affairs.jpg',
} as const
const photo = (src: string) => (existsSync(path.join(process.cwd(), 'public', src)) ? src : null)

/**
 * Home: a greeting, then two columns. Main: PSC updates (the lead box — live, sliding, over an exam
 * photo), this week's tasks, the Smart Topics banner and, for staff, every student's progress. Side:
 * current affairs (a smaller live sliding box), the Smart Topics figures and chart in one compact
 * card, and the next exam.
 * Students see their own figures; staff see the class's. Phones stack it all, PSC news first.
 * The news is gathered from the source feeds whenever Home is opened and a feed is due (after the
 * page is sent, so it never slows Home down), and open pages re-read it every few minutes.
 */
export default async function HomePage() {
  const session = await getAccessSession()
  if (!session) return null
  const now = new Date()
  const today = dateInIst(now)
  const name = (session.user?.name ?? session.email ?? 'there').split(/[ @]/)[0]
  const dateParts = {
    weekday: fmt(today, { weekday: 'long' }),
    day: fmt(today, { day: 'numeric' }),
    month: fmt(today, { month: 'short' }).toUpperCase(),
  }
  const isStaff = sessionCan(session, 'task:manage') || sessionCan(session, 'smart-topic:manage') || sessionCan(session, 'update:manage')

  // Fresh news (sources checked in the last 20 minutes are skipped) and the exam calendar from Kerala PSC's
  // examination programme (skipped if checked in the last 6 hours).
  // `urgent` (a box is empty): retry after a minute instead of waiting out the usual interval.
  const fetchNews = (urgent = false) => gatherNews(gatherDeps, new Date(), { manual: urgent }).catch((e) => console.error('[news-gather] home', e))
  const fetchExams = (urgent = false) => syncExamProgramme(programmeDeps, today, new Date(), { force: urgent }).catch((e) => console.error('[exam-programme] home', e))

  let updates = await getHomeUpdates(updatesRepository, today)
  const emptyNews = !updates.affairs.length || !updates.psc.length
  const emptyExam = !nextExam(updates.exams, today)
  if (emptyNews || emptyExam) {
    // A box would be empty: wait for the fetch (capped) rather than show it empty, then read again.
    const waitFor = [emptyNews ? fetchNews(true) : null, emptyExam ? fetchExams(true) : null].filter(Boolean)
    await Promise.race([Promise.all(waitFor), new Promise((r) => setTimeout(r, 20_000))])
    updates = await getHomeUpdates(updatesRepository, today)
  }
  if (!emptyNews) after(() => fetchNews())
  if (!emptyExam) after(() => fetchExams())

  const story = (n: NewsItemEntity): CarouselStory => ({
    id: n.id,
    category: n.category,
    title: n.title,
    summary: n.summary,
    link: n.link,
    age: age(n.publishedAt, now),
    source: n.source ?? null,
  })
  const psc = updates.psc.map(story)
  const affairs = updates.affairs.map(story)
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

  const board = isStaff ? await staffBoard(today) : await studentBoard(session.user?.id ?? null, today)

  // Two columns from `lg`. Below that the column wrappers are `contents`, so every block is one item
  // of a single column and `order-*` puts them in reading order: PSC, current affairs, tasks, Smart Topics…
  const reset = 'lg:order-none'
  return (
    <div className="space-y-6">
      <LiveRefresh />
      <TopBar
        name={name}
        part={partOfDay(now)}
        date={dateParts}
        chips={[...board.chips, ...(exam && exam.daysLeft <= 60 ? [{ icon: CalendarCheck, tone: 'red' as const, label: exam.daysLeft === 0 ? `${exam.title} is today` : `${exam.title} in ${exam.daysLeft} ${exam.daysLeft === 1 ? 'day' : 'days'}` }] : [])]}
      />
      <AgentNotes place="dashboard" label="Home" />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        {/* Main column */}
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-7">
          <NewsCarousel
            className={cn('order-1 lg:min-h-[20rem]', reset)}
            title="PSC updates"
            kind="psc"
            stories={psc}
            image={photo(NEWS_PHOTOS.psc)}
            imageCredit={PHOTO_CREDITS.psc}
            tint="#14153b"
            malayalam
            empty="PSC news will appear here as Kerala PSC publishes it."
          />
          <div className={cn('order-4 min-w-0', reset)}>{board.tasks}</div>
          <section className={cn('order-5 min-w-0', reset)}>
            <SectionHead title="Smart Topics">
              <MoreLink href="/smart-topics">Open Smart Topics</MoreLink>
            </SectionHead>
            {board.hero}
          </section>
          {board.students && <div className={cn('order-7 min-w-0', reset)}>{board.students}</div>}
        </div>

        {/* Side column */}
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
          <NewsCarousel
            className={cn('order-2 lg:min-h-[20rem]', reset)}
            title="Current affairs"
            kind="affairs"
            stories={affairs}
            image={photo(NEWS_PHOTOS.affairs)}
            tint="#1d3f87"
            empty="Current affairs will appear here through the day."
          />
          <div className={cn('order-3', reset)}>
            <NextExamCard exam={exam} />
          </div>
          {board.figures.length > 0 && (
            <section className={cn(card, 'order-6 p-4', reset)}>
              <h2 className="mb-3 text-base font-extrabold tracking-tight">{board.chartTitle}</h2>
              <RingFigures items={board.figures} />
              <div className="mt-4">
                <StatsChart series={board.chart} bare />
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

/** Credits the CC licences require for the backdrop photos (see public/home/CREDITS.md). */
const PHOTO_CREDITS = {
  psc: { text: 'Yann · CC BY-SA 4.0', href: 'https://commons.wikimedia.org/wiki/File:Exams_in_Jaura,_India.jpg' },
}

interface Board {
  hero: React.ReactNode
  figures: RingFigure[]
  /** Live facts in the welcome band (the next exam is added for everyone). */
  chips: GreetChip[]
  chartTitle: string
  chart: ChartSeries[]
  /** This week's tasks section. */
  tasks: React.ReactNode
  /** Staff only: the student list. */
  students?: React.ReactNode
}

/** The week's task cards: one swipeable row on phones (instead of a tall 2×2 block), four across from md. */
const taskRow = '-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pt-1 pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0 md:pt-0 md:pb-0 [&::-webkit-scrollbar]:hidden'

const minutes = (sec: number) => {
  const m = Math.round(sec / 60)
  return m >= 60 ? `${(m / 60).toFixed(1).replace(/\.0$/, '')}h` : `${m}m`
}

/* ── students: their own day, figures and chart ───────────────────────────── */

async function studentBoard(me: string | null, today: string): Promise<Board> {
  const waitingHero = <Hero eyebrow="Smart Topics" title="Your 90 days start soon — your coordinator will add you to a programme." />
  if (!me)
    return {
      hero: waitingHero,
      figures: [],
      chips: [],
      chartTitle: 'Your statistics',
      chart: [],
      tasks: null,
    }

  const [journey, weeks] = await Promise.all([getJourney(programmeRepository, me, today), getStudentBoard(taskRepository, me, today, await joinedOn(taskRepository, me))])
  const week = weeks.find((w) => w.tag === 'this') ?? null
  const started = journey && journey.currentDay >= 1 ? journey : null
  const a = started ? analysisOf(started) : null

  let hero = waitingHero
  if (started) {
    const dayNumber = started.today?.dayNumber ?? Math.min(started.currentDay, PROGRAMME_DAYS)
    const title = started.days[dayNumber - 1]?.title ?? 'Topic coming soon'
    hero = (
      <Hero
        eyebrow={`Smart Topics · Day ${dayNumber} of ${PROGRAMME_DAYS}`}
        title={title}
        ring={{
          value: started.readCount,
          total: PROGRAMME_DAYS,
          big: started.readCount,
          small: `of ${PROGRAMME_DAYS} done`,
        }}
        actions={
          <>
            <HeroAction href={`${started.links.dayBase}/${dayNumber}`} primary>
              {started.doneToday ? "Review today's topic" : "Start today's topic"} <ArrowRight className="size-4" aria-hidden />
            </HeroAction>
            <HeroAction href="/smart-topics">My progress</HeroAction>
          </>
        }
      />
    )
  }

  const accuracy = a?.quickCheckPct != null ? Math.round(a.quickCheckPct) : null
  const streak = started?.streak ?? 0
  const chips: GreetChip[] = []
  if (streak > 0) chips.push({ icon: Fire, tone: 'orange', label: `${streak}-day streak` })
  if (started) chips.push(started.doneToday ? { icon: CheckCircle, tone: 'green', label: "Today's topic done" } : { icon: Sparkle, tone: 'blue', label: "Today's topic is waiting" })
  if (week) {
    const left = week.cards.filter((c) => c.mark === 'open').length
    chips.push(left ? { icon: ClipboardText, tone: 'violet', label: `${left} ${left === 1 ? 'task' : 'tasks'} left this week` } : { icon: ClipboardText, tone: 'green', label: 'All tasks done this week' })
  }
  const figures: RingFigure[] = [
    {
      value: started?.readCount ?? 0,
      total: PROGRAMME_DAYS,
      big: `${started?.readCount ?? 0}`,
      unit: `/${PROGRAMME_DAYS}`,
      label: 'Smart Topics completed',
      color: COLORS.blue,
    },
    {
      value: week?.done ?? 0,
      total: week?.cards.length ?? 0,
      big: `${week?.done ?? 0}/${week?.cards.length ?? 0}`,
      label: 'Weekly tasks done',
      color: COLORS.violet,
    },
    {
      value: accuracy ?? 0,
      total: 100,
      big: accuracy !== null ? `${accuracy}%` : '–',
      label: 'Quiz accuracy',
      color: COLORS.green,
    },
    {
      value: Math.min(streak, 7),
      total: 7,
      big: `${streak}`,
      unit: streak === 1 ? 'day' : 'days',
      label: 'Daily streak',
      color: COLORS.orange,
    },
  ]

  // dayLog is newest first; the chart reads oldest → newest.
  const log = started ? [...started.dayLog].reverse() : []
  const timed = log.filter((d) => d.studySeconds !== null).slice(-7)
  const checked = log.filter((d) => d.score !== null && d.total).slice(-7)
  const exams = (a?.exams ?? []).filter((e) => e.pct !== null).slice(-7)
  const chart: ChartSeries[] = [
    {
      key: 'time',
      label: 'Study time',
      empty: 'Finish a topic to see your study time.',
      points: timed.map((d) => ({
        label: `D${d.dayNumber}`,
        value: (d.studySeconds ?? 0) / 60,
        display: minutes(d.studySeconds ?? 0),
      })),
    },
    {
      key: 'quiz',
      label: 'Quiz scores',
      max: 100,
      empty: 'Take a quick check to see your scores.',
      points: checked.map((d) => ({
        label: `D${d.dayNumber}`,
        value: percent(d.score ?? 0, d.total ?? 0),
        display: `${percent(d.score ?? 0, d.total ?? 0)}%`,
      })),
    },
    {
      key: 'exams',
      label: 'Exams',
      max: 100,
      empty: 'Your exam scores will show here.',
      points: exams.map((e) => ({
        label: `D${e.dayNumber}`,
        value: e.pct ?? 0,
        display: `${Math.round(e.pct ?? 0)}%`,
      })),
    },
  ]

  const tasks = week && (
    <section>
      <SectionHead title="This week's tasks">
        <MetaChip>{weekLabel(week.week.startsOn)}</MetaChip>
        <MoreLink href="/tasks">All tasks</MoreLink>
      </SectionHead>
      <div className={taskRow}>{studentTaskCards(week, today)}</div>
    </section>
  )

  return { hero, figures, chips, chartTitle: 'Your statistics', chart, tasks }
}

function analysisOf(j: Journey): Analysis {
  return analyse({
    currentDay: j.currentDay,
    days: j.days.map((d) => {
      const log = j.dayLog.find((l) => l.dayNumber === d.dayNumber)
      return {
        dayNumber: d.dayNumber,
        done: d.state === 'read',
        score: log?.score ?? null,
        total: log?.total ?? null,
        studySeconds: log?.studySeconds ?? null,
        notesSaved: log?.notesSaved ?? false,
      }
    }),
    exams: j.exams.map((e) => ({
      dayNumber: e.slot.dayNumber,
      kind: e.slot.kind,
      state: e.state,
      attempt: e.attempt,
    })),
  })
}

/** The week's tasks as cards, each with one short status. */
function studentTaskCards(w: StudentBoardWeek, today: string) {
  return w.cards.map(({ task, progress, mark }) => {
    const isExam = TASK_KIND_INFO[task.kind].mode === 'exam'
    const weekday = fmt(isExam ? task.opensOn : task.dueOn, {
      weekday: 'long',
    })
    let status: string
    let tone: 'plain' | 'good' | 'bad' | 'warn' = 'plain'
    let bar = 0
    if (mark === 'done') {
      status = progress.score ? `Scored ${percent(progress.score.score, progress.score.total)}%` : progress.status === 'done' ? 'Checked' : 'Sent for checking'
      tone = 'good'
      bar = 100
    } else if (mark === 'missed') {
      status = 'Missed'
      tone = 'bad'
    } else if (progress.status === 'redo') {
      status = 'Redo asked'
      tone = 'bad'
      bar = 50
    } else if (progress.status === 'in_progress') {
      status = 'In progress'
      tone = 'warn'
      bar = 50
    } else if (task.dueOn === today) {
      status = isExam ? 'Today' : 'Due today'
      tone = 'warn'
    } else status = isExam ? `Opens ${weekday}` : `Due ${weekday}`
    return <TaskCard key={task.id} href={`/tasks/${task.id}`} kind={task.kind} title={task.title} status={status} statusTone={tone} progress={bar} mark={mark} />
  })
}

/* ── staff: the class's day, figures, chart and student list ──────────────── */

async function staffBoard(today: string): Promise<Board> {
  const [tasks, programmes] = await Promise.all([getStaffBoard(taskRepository, today), listProgrammes(programmeRepository, { canManage: true })])
  const week = tasks.weeks.find((w) => w.tag === 'this')
  const toCheck = week?.summaries.reduce((n, s) => n + s.toCheck, 0) ?? 0
  // The programme the class is in: the published one with the most students.
  const programme = [...programmes].sort((a, b) => Number(b.published) - Number(a.published) || b.students - a.students)[0] ?? null
  const analyses = programme ? await listStudentAnalyses(programmeRepository, programme.id, today) : []
  const cls = classSummary(analyses)
  const taskCount = week?.summaries.length ?? 0

  const hero = (
    <Hero
      eyebrow={programme ? `Smart Topics · ${programme.title}` : 'Smart Topics'}
      title={
        !programme ? (
          'Create the first programme in Smart Topics to follow the class here.'
        ) : cls.started === 0 ? (
          'No students have started yet.'
        ) : (
          <>
            <span className="text-[#f2b705]">{cls.doneToday}</span> of {cls.started} students finished today&apos;s topic
          </>
        )
      }
      ring={
        cls.started > 0
          ? {
              value: cls.doneToday,
              total: cls.started,
              big: `${percent(cls.doneToday, cls.started)}%`,
              small: 'done today',
            }
          : undefined
      }
      actions={
        <>
          <HeroAction href="/tasks" primary>
            <ClipboardText weight="fill" className="size-4" aria-hidden />
            Check papers
            {toCheck > 0 && <span className="rounded-full bg-[#14153b] px-1.5 text-[11px] text-[#f2b705]">{toCheck}</span>}
          </HeroAction>
          <HeroAction href="/updates">
            <Megaphone weight="fill" className="size-4" aria-hidden />
            Post an update
          </HeroAction>
        </>
      }
    />
  )

  const students = tasks.students.length
  const weekComplete = taskCount ? tasks.students.filter((s) => (tasks.thisWeekByStudent[s.id] ?? 0) >= taskCount).length : 0
  const figures: RingFigure[] = [
    {
      value: cls.doneToday,
      total: cls.started,
      big: `${cls.doneToday}/${cls.started}`,
      label: 'Finished today’s topic',
      color: COLORS.blue,
    },
    {
      value: weekComplete,
      total: students,
      big: `${weekComplete}/${students}`,
      label: 'Finished all weekly tasks',
      color: COLORS.violet,
    },
    {
      value: cls.avgAttendance ?? 0,
      total: 100,
      big: cls.avgAttendance !== null ? `${cls.avgAttendance}%` : '–',
      label: 'Average attendance',
      color: COLORS.green,
    },
    {
      value: cls.regular,
      total: cls.started,
      big: `${cls.regular}/${cls.started}`,
      label: 'Regular (5+ of 7 days)',
      color: COLORS.orange,
    },
  ]

  const chart: ChartSeries[] = [
    {
      key: 'topics',
      label: 'Smart Topics',
      empty: 'Daily completions will show here.',
      points: cls.started
        ? cls.activity.map((n, i) => ({
            label: fmt(addDays(today, i - (cls.activity.length - 1)), {
              weekday: 'short',
            }).slice(0, 2),
            value: n,
            display: `${n}`,
          }))
        : [],
    },
    {
      key: 'tasks',
      label: 'Weekly tasks',
      max: 100,
      empty: 'This week’s hand-ins will show here.',
      points: (week?.summaries ?? []).map((s) => ({
        label: SHORT_NAME[s.task.kind].split(' ')[0],
        value: percent(s.handedIn, s.students),
        display: `${s.handedIn}/${s.students}`,
      })),
    },
  ]

  // One row per student: the task list's students, plus anyone in Smart Topics who isn't on it.
  const byUser = new Map(analyses.map((x) => [x.appUserId, x]))
  const people = [
    ...tasks.students.map((p) => ({
      id: p.id,
      name: p.name?.trim() || p.email,
    })),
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

  const tasksSection = week && (
    <section>
      <SectionHead title="This week's tasks">
        <MetaChip>{weekLabel(week.week.startsOn)}</MetaChip>
        <MoreLink href="/tasks">All tasks</MoreLink>
      </SectionHead>
      <div className={taskRow}>
        {week.summaries.map((s) => (
          <TaskCard
            key={s.task.id}
            href={`/tasks/${s.task.id}`}
            kind={s.task.kind}
            title={s.task.title}
            status={`${s.handedIn} of ${s.students} handed in`}
            statusTone={s.students > 0 && s.handedIn === s.students ? 'good' : 'plain'}
            progress={percent(s.handedIn, s.students)}
            badge={s.toCheck > 0 ? `${s.toCheck} to check` : undefined}
          />
        ))}
      </div>
    </section>
  )

  const chips: GreetChip[] = []
  if (toCheck > 0) chips.push({ icon: ClipboardText, tone: 'violet', label: `${toCheck} ${toCheck === 1 ? 'paper' : 'papers'} to check` })
  if (cls.started > 0) chips.push({ icon: CheckCircle, tone: 'green', label: `${cls.doneToday}/${cls.started} finished today's topic` })

  return {
    hero,
    figures,
    chips,
    chartTitle: 'Class statistics',
    chart,
    tasks: tasksSection,
    students: <ClassStudents rows={rows} />,
  }
}
