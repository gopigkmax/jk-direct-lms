import { after } from 'next/server'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { LiveRefresh } from '@/components/home/live-refresh'
import { PorcelainHome, type HomeData } from '@/components/porcelain/home'
import type { PaperTileData } from '@/components/porcelain/paper-tile'
import { Sym } from '@/components/porcelain/ui'
import { gatherNews } from '@/modules/updates/application/gather'
import { gatherDeps } from '@/modules/updates/infrastructure/news-sources'
import { syncExamProgramme } from '@/modules/updates/application/exam-programme'
import { programmeDeps } from '@/modules/updates/infrastructure/psc-exam-programme'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getJourney, listProgrammes, listStudentAnalyses, percent } from '@/modules/mentorship/application/use-cases'
import { classSummary } from '@/modules/mentorship/domain/class-summary'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { getStaffBoard, getStudentBoard, joinedOn, type StudentBoardWeek } from '@/modules/tasks/application/use-cases'
import { TASK_KIND_INFO, dateInIst, type TaskKind } from '@/modules/tasks/domain/task'
import { updatesRepository } from '@/modules/updates/infrastructure/prisma-updates-repository'
import { getHomeUpdates } from '@/modules/updates/application/use-cases'
import { daysUntil, nextExam } from '@/modules/updates/domain/updates'
import { storyLink } from '@/modules/updates/domain/gather'
import { partOfDay } from '@/components/home/home-blocks'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'
import { SUBJECT_NAME, examSoonLabel } from '@/modules/tasks/domain/monthly-exam'
import { getMonthlyCards } from '@/modules/tasks/application/monthly-exam'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'
import { getBanner } from '@/modules/advanced-topics/application/advanced-topics'
import { AdvancedTopicsBanner } from '@/components/advanced-topics/home-banner'

const fmt = (date: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
/** The weekly exam on its Home tile: "Opens by Sunday" until its paper is in, then "Closes Sunday". */
const examWhen = (t: { opensOn: string; dueOn: string }, today: string) => (t.opensOn > today ? `Opens by ${fmt(t.opensOn, { weekday: 'long' })}` : `${t.dueOn < today ? 'Closed' : 'Closes'} ${fmt(t.dueOn, { weekday: 'long' })}`)

const SHORT: Record<TaskKind, string> = { current_affairs: 'Current affairs', maths: 'Maths', vocabulary: 'Vocabulary', exam: 'Weekly exam' }

/** The parts of Home that differ between a student and staff. */
type Board = Pick<HomeData, 'banner' | 'ring' | 'tiles' | 'noTiles' | 'chart' | 'podium'>

/**
 * Home, in the Porcelain look: today's topic on a green banner, the ring and the next exam beside it;
 * the week's papers and a small chart; the news and the top three. Students see their own figures,
 * staff the class's. The news is gathered from the source feeds whenever Home is opened and a feed is
 * due (after the page is sent, so it never slows Home down), and open pages re-read it every few minutes.
 */
export default async function HomePage() {
  const session = await getAccessSession()
  if (!session) return null
  const now = new Date()
  const today = dateInIst(now)
  const name = (session.user?.name ?? session.email ?? 'there').split(/[ @]/)[0]
  const isStaff = sessionCan(session, 'task:manage') || sessionCan(session, 'smart-topic:manage') || sessionCan(session, 'update:manage')

  // Fresh news (sources checked in the last 20 minutes are skipped) and the exam calendar from Kerala PSC's
  // examination programme (skipped if checked in the last 6 hours).
  // `urgent` (a box is empty): retry after a minute instead of waiting out the usual interval.
  const fetchNews = (urgent = false) => gatherNews(gatherDeps, new Date(), { manual: urgent }).catch((e) => console.error('[news-gather] home', e))
  const fetchExams = (urgent = false) => syncExamProgramme(programmeDeps, today, new Date(), { force: urgent }).catch((e) => console.error('[exam-programme] home', e))

  // Everything Home shows is read side by side: none of it waits for another part.
  const greeting = `Good ${partOfDay(now)}, ${name} · ${fmt(today, { weekday: 'long', day: 'numeric', month: 'long' })}`
  const [firstUpdates, board, monthlyCards, advanced] = await Promise.all([
    getHomeUpdates(updatesRepository, today),
    isStaff ? staffBoard(today, greeting, { topics: sessionCan(session, 'smart-topic:manage'), tasks: sessionCan(session, 'task:manage'), classProgress: sessionCan(session, 'progress:view-class') }) : studentBoard(session.user?.id ?? null, today, greeting),
    sessionCan(session, 'task:view') ? getMonthlyCards(monthlyExamRepository, session.user?.id ?? null, today) : null,
    // The Advanced Topics strip, for those who may see it, while the director has it on.
    sessionCan(session, 'advanced-topic:view') ? getBanner(advancedTopicsRepository).catch(() => null) : null,
  ])
  let updates = firstUpdates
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

  // Two of each first, so neither side crowds the other out; the rest follow and scroll inside the box.
  const rows = (items: typeof updates.psc, tag: 'PSC' | 'News') => items.map((n) => ({ id: n.id, tag, title: n.title, link: storyLink(n.link, n.source), source: n.source ?? null, ml: tag === 'PSC' }))
  const psc = rows(updates.psc, 'PSC')
  const affairs = rows(updates.affairs, 'News')
  const news = [...psc.slice(0, 2), ...affairs.slice(0, 2), ...psc.slice(2), ...affairs.slice(2)]

  const upcoming = nextExam(updates.exams, today)
  const canPapers = sessionCan(session, 'exam-paper:view')

  // The monthly exams live on Tasks; Home only says when one is near, the one closing first.
  const monthly = Object.values(monthlyCards ?? {})
  const near = monthly
    .map(({ exam, status }) => ({ exam, label: examSoonLabel(exam, today, { submitted: status === 'done', questions: exam.questions }) }))
    .filter((x) => x.label)
    .sort((a, b) => a.exam.closesOn.localeCompare(b.exam.closesOn))[0]
  const soon = near?.label

  const data: HomeData = {
    ...board,
    exam: {
      days: upcoming ? daysUntil(today, upcoming.examOn) : null,
      title: upcoming ? upcoming.title : 'No exam date yet',
      date: upcoming ? fmt(upcoming.examOn, { weekday: 'short', day: 'numeric', month: 'short' }) : null,
      action: canPapers ? { href: '/exams', label: 'Previous year papers' } : { href: '/smart-topics', label: 'Open Smart Topics' },
    },
    news,
    canPost: sessionCan(session, 'update:manage'),
    examSoon: soon ? { label: `${SUBJECT_NAME[near.exam.subject]}: ${soon.charAt(0).toLowerCase()}${soon.slice(1)}`, href: '/tasks' } : undefined,
  }

  return (
    <>
      <LiveRefresh />
      <PorcelainHome data={data} promo={advanced ? <AdvancedTopicsBanner banner={advanced} manager={sessionCan(session, 'advanced-topic:manage')} /> : undefined}>
        <AgentNotes place="dashboard" label="Home" />
      </PorcelainHome>
    </>
  )
}

/* ── students: their own topic, papers and scores ─────────────────────────── */

async function studentBoard(me: string | null, today: string, greeting: string): Promise<Board> {
  const [journey, weeks] = me
    ? await Promise.all([getJourney(programmeRepository, me, today), joinedOn(taskRepository, me).then((j) => getStudentBoard(taskRepository, me, today, j))])
    : [null, [] as StudentBoardWeek[]]
  const week = weeks.find((w) => w.tag === 'this') ?? null
  const started = journey && journey.currentDay >= 1 ? journey : null
  const day = started ? (started.today?.dayNumber ?? Math.min(started.currentDay, PROGRAMME_DAYS)) : null
  const left = week ? week.cards.filter((c) => c.mark === 'open').length : 0

  const banner: Board['banner'] =
    started && day
      ? {
          eyebrow: greeting,
          title: started.days[day - 1]?.title ?? 'Topic coming soon',
          facts: [
            { icon: <Sym name="local_fire_department" />, text: `${started.streak}-day streak` },
            { icon: <Sym name="task_alt" />, text: left ? `${left} ${left === 1 ? 'task' : 'tasks'} left this week` : 'Tasks all done' },
          ],
          primary: { href: `${started.links.dayBase}/${day}`, label: started.doneToday ? "Review today's topic" : "Open today's topic" },
          secondary: { href: '/tasks', label: 'My tasks' },
        }
      : { eyebrow: greeting, title: 'Your 90 days start soon', sub: 'Your coordinator will add you to a programme.', primary: { href: '/smart-topics', label: 'Open Smart Topics' } }

  // dayLog is newest first; the chart reads oldest → newest.
  const scores = (started ? [...started.dayLog].reverse() : [])
    .filter((d) => d.score !== null && d.total)
    .slice(-14)
    .map((d) => percent(d.score ?? 0, d.total ?? 0))
  const average = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null

  const tiles: PaperTileData[] = (week?.cards ?? []).map(({ task, progress, mark }) => {
    const exam = TASK_KIND_INFO[task.kind].mode === 'exam'
    const score = progress.score ? percent(progress.score.score, progress.score.total) : null
    const action =
      progress.score ? 'See answers' : progress.status === 'overdue' ? 'Upload late' : mark === 'done' || mark === 'missed' ? 'View' : progress.status === 'upcoming' ? 'Opens soon' : progress.status === 'no_questions' ? 'View' : progress.status === 'in_progress' ? 'Continue exam' : exam ? 'Start exam' : progress.fileCount ? 'Add pages' : 'Upload'
    return {
      kind: task.kind,
      href: `/tasks/${task.id}`,
      title: SHORT[task.kind],
      due: exam ? examWhen(task, today) : `Due ${fmt(task.dueOn, { weekday: 'long' })}`,
      figure: score !== null ? `${score}%` : mark === 'done' ? '✓' : mark === 'missed' ? '✗' : exam ? `${task.durationMinutes ?? 30}` : `${progress.fileCount}`,
      caption: score !== null ? 'scored' : mark === 'done' ? 'sent in' : mark === 'missed' ? 'missed' : exam ? (
        <>
          minutes<span className="max-sm:hidden">, one attempt</span>
        </>
      ) : progress.fileCount === 1 ? 'file sent' : 'files sent',
      pct: mark === 'done' ? 100 : progress.fileCount ? 60 : 0,
      action,
      badge: progress.status === 'redo' ? 'Redo' : undefined,
    }
  })

  const ranked = started?.ranking.top.filter((r) => r.points > 0) ?? []
  const below = started?.ranking.me

  return {
    banner,
    ring: {
      title: `Your ${PROGRAMME_DAYS} days`,
      value: started?.readCount ?? 0,
      total: PROGRAMME_DAYS,
      caption: `of ${PROGRAMME_DAYS} days done`,
      action: { href: '/smart-topics', label: 'My plan' },
    },
    tiles,
    noTiles: 'No tasks set this week yet.',
    chart: { title: 'Your quiz scores', big: average !== null ? `${average}%` : '–', caption: scores.length ? `average of your last ${scores.length} quick checks` : 'no quick checks yet', values: scores, empty: 'Take a quick check to see your scores here.' },
    podium: {
      title: 'Top students',
      people: ranked.map((r) => ({ name: r.id === me ? 'You' : r.name.split(' ')[0], value: `${r.points}` })),
      href: '/smart-topics#rank',
      empty: 'Finish a day to appear here.',
      you: below && below.points > 0 ? { rank: below.rank, value: `${below.points}`, move: started.ranking.move } : undefined,
    },
  }
}

/* ── staff: the class's topic, papers and ranks ───────────────────────────── */

async function staffBoard(today: string, greeting: string, can: { topics: boolean; tasks: boolean; classProgress: boolean }): Promise<Board> {
  const forClass = async () => {
    const programmes = await listProgrammes(programmeRepository, { canManage: true })
    // The programme the class is in: the published one with the most students.
    const programme = [...programmes].sort((a, b) => Number(b.published) - Number(a.published) || b.students - a.students)[0] ?? null
    if (!programme) return { programme, analyses: [], row: null, questions: [], notes: [] }
    const [analyses, latest] = await Promise.all([
      listStudentAnalyses(programmeRepository, programme.id, today),
      programmeRepository.listDays(programme.id).then(async (days) => {
        // The latest day written is where the class is (the same rule as the director's Smart Topics board).
        const row = days.reduce<(typeof days)[number] | null>((a, d) => (a && a.dayNumber >= d.dayNumber ? a : d), null)
        const [questions, notes] = row ? await Promise.all([programmeRepository.listDayQuestions(row.id), programmeRepository.teacherFiles(row.id)]) : [[], []]
        return { row, questions, notes }
      }),
    ])
    return { programme, analyses, ...latest }
  }
  const [tasks, { programme, analyses, row, questions, notes }] = await Promise.all([getStaffBoard(taskRepository, today), forClass()])
  const week = tasks.weeks.find((w) => w.tag === 'this')
  const cls = classSummary(analyses)
  // Never a way to a screen the person's role does not have.
  const elsewhere = can.topics ? { href: '/smart-topics', label: 'Open Smart Topics' } : can.tasks ? { href: '/tasks', label: 'Open Tasks' } : { href: '/updates', label: 'Post an update' }
  const day = row ? Math.min(row.dayNumber, PROGRAMME_DAYS) : null

  const banner: Board['banner'] =
    programme && row && day
      ? {
          eyebrow: greeting,
          title: row.title || 'Topic coming soon',
          facts: [
            { icon: <Sym name="menu_book" />, text: `${notes.length} note ${notes.length === 1 ? 'file' : 'files'}` },
            { icon: <Sym name="quiz" />, text: `${questions.length} ${questions.length === 1 ? 'question' : 'questions'}` },
            ...(cls.avgAttendance !== null ? [{ icon: <Sym name="military_tech" />, text: `Attendance ${cls.avgAttendance}%` }] : []),
          ],
          primary: can.topics ? { href: `/smart-topics/${programme.id}/day/${day}`, label: 'Open the latest day' } : elsewhere,
          secondary: can.topics ? { href: `/smart-topics/${programme.id}/day/${day}/edit`, label: 'Edit notes and quiz' } : undefined,
        }
      : {
          eyebrow: greeting,
          title: programme ? 'The programme has not started yet' : 'Create your first programme',
          primary: elsewhere,
        }

  const tiles: PaperTileData[] = (can.tasks ? (week?.summaries ?? []) : []).map((s) => {
    const exam = TASK_KIND_INFO[s.task.kind].mode === 'exam'
    return {
      kind: s.task.kind,
      href: `/tasks/${s.task.id}`,
      title: SHORT[s.task.kind],
      due: exam ? examWhen(s.task, today) : `Due ${fmt(s.task.dueOn, { weekday: 'long' })}`,
      figure: `${s.handedIn}`,
      caption: `of ${s.students} ${exam ? 'sat' : 'handed in'}`,
      pct: percent(s.handedIn, s.students),
      action: exam ? 'Manage exam' : s.toCheck > 0 ? `Check ${s.toCheck} ${s.toCheck === 1 ? 'paper' : 'papers'}` : 'View papers',
    }
  })

  // The class figures here are this programme's: Progress opens on the same one, for those who may see it.
  const classLink = can.classProgress ? { href: `/progress?tab=smart${programme ? `&p=${encodeURIComponent(programme.id)}` : ''}`, label: 'Class analysis' } : elsewhere
  const top = analyses
    .filter((x) => x.analysis.score !== null)
    .sort((a, b) => (b.analysis.score ?? 0) - (a.analysis.score ?? 0))
    .slice(0, 3)

  const activity = cls.activity
  const daily = activity.length ? Math.round(activity.reduce((a, b) => a + b, 0) / activity.length) : 0

  return {
    banner,
    ring: {
      title: 'Finished today',
      value: cls.doneToday,
      total: cls.started,
      caption: `of ${cls.started}`,
      action: classLink,
    },
    tiles,
    noTiles: 'No tasks set this week yet.',
    chart: {
      title: 'Class activity',
      big: cls.started ? `${daily}` : '–',
      caption: 'finished a day, on average, last 14 days',
      values: cls.started ? activity : [],
      empty: 'Daily completions will show here.',
      badge: cls.started ? `${cls.regular} regular` : undefined,
    },
    podium: {
      title: 'Top students',
      people: top.map((x) => ({ name: x.name.split(' ')[0], value: `${Math.round(x.analysis.score ?? 0)}` })),
      href: classLink.href,
      empty: 'Scores appear once students start.',
    },
  }
}
