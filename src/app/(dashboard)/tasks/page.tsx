import Link from 'next/link'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { MarkDot, ShareDot, WeekCard, WeekRow } from '@/components/tasks/task-bits'
import { ChartCard, ClassExam, ClassPaper, PersonExam, PersonPaper, RingCard, WeekBoard } from '@/components/tasks/task-tiles'
import { PC } from '@/components/porcelain/ui'
import { StudentPicker } from '@/components/tasks/student-picker'
import { SmartTopicsMissed } from '@/components/tasks/smart-topics-missed'
import { getMissedDays } from '@/modules/mentorship/application/use-cases'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { getStaffBoard, getStudentBoard, joinedOn } from '@/modules/tasks/application/use-cases'
import { TASK_KIND_INFO, dateInIst, shortDate, weekLabel } from '@/modules/tasks/domain/task'
import { MonthlyExamCard } from '@/components/current-affairs/monthly-card'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'
import { getMonthlyCard } from '@/modules/tasks/application/monthly-exam'
import { monthLabel } from '@/modules/tasks/domain/monthly-exam'

const isExam = (kind: keyof typeof TASK_KIND_INFO) => TASK_KIND_INFO[kind].mode === 'exam'

function Heading({ week, children }: { week: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-extrabold tracking-[-0.02em] max-sm:text-lg">
        Weekly tasks <span className="text-base font-semibold text-fg-2 max-sm:hidden">· {week}</span>
      </h1>
      {children}
    </div>
  )
}

/**
 * Weekly tasks, in the Porcelain look: a slim card per week with four circles (tick done, cross missed),
 * then the chosen week: the exam on the banner, the week in a ring, the weeks in a chart, and the three
 * papers, each with its own button. Staff see the class's numbers, or pick one student to see theirs.
 */
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ week?: string; student?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:view')) return <NotInYourRole what="weekly tasks" />
  const { week: weekId, student } = await searchParams
  const today = dateInIst(new Date())
  const notes = <AgentNotes place="tasks" label="Tasks" permission="task:view" />

  if (sessionCan(session, 'task:manage')) {
    const board = await getStaffBoard(taskRepository, today)
    const monthly = await getMonthlyCard(monthlyExamRepository, null, today)
    const studentId = student && board.students.some((s) => s.id === student) ? student : null
    // The student's own join date, so staff see exactly what the student sees (no tasks from before they joined).
    const studentWeeks = studentId ? await getStudentBoard(taskRepository, studentId, today, await joinedOn(taskRepository, studentId)) : null
    const studentMissed = studentId && sessionCan(session, 'smart-topic:manage') ? await getMissedDays(programmeRepository, studentId, today) : null
    const selected = board.weeks.find((w) => w.week.id === weekId) ?? board.weeks.find((w) => w.tag === 'this') ?? board.weeks[0]
    const studentWeek = studentWeeks?.find((w) => w.week.id === selected.week.id) ?? null
    const q = (wid: string) => `/tasks?week=${wid}${studentId ? `&student=${studentId}` : ''}`

    const toCheck = selected.summaries.reduce((n, s) => n + s.toCheck, 0)
    const allIn = selected.summaries.filter((s) => s.students > 0 && s.handedIn === s.students).length
    const exam = selected.summaries.find((s) => isExam(s.task.kind))
    const papers = selected.summaries.filter((s) => !isExam(s.task.kind))
    const card = (id: string) => studentWeek?.cards.find((c) => c.task.id === id)
    const examCard = exam && card(exam.task.id)
    // The share of the class's work handed in, week by week, up to this one.
    const history = board.weeks.filter((w) => w.tag !== 'next').slice(-8)
    const share = history.map((w) => {
      const all = w.summaries.reduce((n, s) => n + s.students, 0)
      return all ? Math.round((w.summaries.reduce((n, s) => n + s.handedIn, 0) / all) * 100) : 0
    })
    const handedIn = selected.summaries.reduce((n, s) => n + s.handedIn, 0)
    const expected = selected.summaries.reduce((n, s) => n + s.students, 0)

    return (
      <div className="space-y-3">
        <Heading week={weekLabel(selected.week.startsOn)}>
          <StudentPicker students={board.students.map((s) => ({ id: s.id, name: s.name ?? s.email }))} selected={studentId} weekId={selected.week.id} />
        </Heading>
        {notes}
        <WeekRow>
          {[...board.weeks].reverse().map((w) => {
            const sw = studentWeeks?.find((x) => x.week.id === w.week.id)
            const waiting = w.summaries.reduce((n, s) => n + s.toCheck, 0)
            const summary = sw ? `${sw.done}/${sw.cards.length}` : waiting ? `${waiting} to check` : ''
            return (
              <WeekCard key={w.week.id} href={q(w.week.id)} startsOn={w.week.startsOn} tag={w.tag} selected={w.week.id === selected.week.id} summary={summary}>
                {sw
                  ? sw.cards.map((c) => <MarkDot key={c.task.id} kind={c.task.kind} mark={c.mark} />)
                  : w.summaries.map((s) => <ShareDot key={s.task.id} kind={s.task.kind} handedIn={s.handedIn} total={s.students} upcoming={s.task.opensOn > today} />)}
              </WeekCard>
            )
          })}
        </WeekRow>
        {/* Staff set the monthly exam up in Settings; this is the way there. */}
        {monthly && (
          <Link href={`/settings/uploads/${monthly.exam.id}`} className="block rounded-full bg-surface px-4 py-2.5 text-[13px] font-bold shadow-soft">
            Current affairs exam · {monthLabel(monthly.exam.month)} · {shortDate(monthly.exam.opensOn)} · {monthly.exam.questions} questions →
          </Link>
        )}
        <WeekBoard
          exam={exam && (examCard ? <PersonExam task={exam.task} progress={examCard.progress} today={today} viewing={studentId ?? undefined} /> : <ClassExam s={exam} today={today} />)}
          ring={
            studentWeek ? (
              <RingCard title="This student" value={studentWeek.done} total={studentWeek.cards.length} caption="done" facts={[{ label: 'Done', value: studentWeek.done, color: PC.em }, { label: 'Missed', value: studentWeek.cards.filter((c) => c.mark === 'missed').length, color: PC.rose }, { label: 'To do', value: studentWeek.cards.filter((c) => c.mark === 'open').length, color: PC.tan }]} />
            ) : (
              <RingCard title="This week" value={handedIn} total={expected} caption="handed in" facts={[{ label: 'To check', value: toCheck, color: PC.rose }, { label: 'All in', value: allIn, color: PC.em }, { label: 'Students', value: board.students.length, color: PC.sky }]} />
            )
          }
          chart={<ChartCard title="Class hand-ins" big={share.length ? `${share.at(-1)}%` : '–'} caption="this week, week by week" values={share} labels={history.map((w) => weekLabel(w.week.startsOn))} empty="The trend shows after two weeks." />}
          papers={papers.map((s) => {
            const c = card(s.task.id)
            return c ? <PersonPaper key={s.task.id} task={s.task} progress={c.progress} today={today} viewing={studentId ?? undefined} /> : <ClassPaper key={s.task.id} s={s} today={today} />
          })}
        />
        {studentMissed && (
          <section className="rounded-[1.75rem] bg-surface p-5 shadow-soft">
            <SmartTopicsMissed summary={studentMissed} who="student" linkDays={false} />
          </section>
        )}
      </div>
    )
  }

  const me = session.user?.id
  if (!me) return <NotInYourRole what="weekly tasks" />
  const weeks = await getStudentBoard(taskRepository, me, today, await joinedOn(taskRepository, me))
  const monthly = await getMonthlyCard(monthlyExamRepository, me, today)
  const myMissed = sessionCan(session, 'smart-topic:view') ? await getMissedDays(programmeRepository, me, today) : null
  const selected = weeks.find((w) => w.week.id === weekId) ?? weeks.find((w) => w.tag === 'this') ?? weeks[weeks.length - 1]

  const thisWeek = weeks.find((w) => w.tag === 'this') ?? selected
  const left = thisWeek.cards.filter((c) => c.mark === 'open').length
  const recent = weeks.filter((w) => w.tag !== 'next').slice(-8)
  const allDone = weeks.reduce((n, w) => n + w.done, 0)
  const allMissed = weeks.reduce((n, w) => n + w.cards.filter((c) => c.mark === 'missed').length, 0)
  const exam = selected.cards.find((c) => isExam(c.task.kind))
  const papers = selected.cards.filter((c) => !isExam(c.task.kind))

  return (
    <div className="space-y-3">
      <Heading week={weekLabel(selected.week.startsOn)}>
        <span className="rounded-full bg-surface px-4 py-2 text-[13px] font-bold shadow-soft max-sm:px-3 max-sm:py-1.5 max-sm:text-xs">{left ? `${left} ${left === 1 ? 'task' : 'tasks'} left this week` : 'All done this week'}</span>
      </Heading>
      {notes}
      <WeekRow>
        {[...weeks].reverse().map((w) => (
          <WeekCard key={w.week.id} href={`/tasks?week=${w.week.id}`} startsOn={w.week.startsOn} tag={w.tag} selected={w.week.id === selected.week.id} summary={`${w.done}/${w.cards.length}`}>
            {w.cards.map((c) => (
              <MarkDot key={c.task.id} kind={c.task.kind} mark={c.mark} />
            ))}
          </WeekCard>
        ))}
      </WeekRow>
      {monthly && <MonthlyExamCard card={monthly} />}
      <WeekBoard
        // Phones: the papers lead unless the exam can be taken now.
        papersFirst={!exam || !['open', 'due_today', 'in_progress'].includes(exam.progress.status)}
        exam={exam && <PersonExam task={exam.task} progress={exam.progress} today={today} />}
        // A student's phone leaves the ring out: the week cards and the line at the top already say it.
        ring={<div className="grid max-sm:hidden"><RingCard title="Chosen week" value={selected.done} total={selected.cards.length} caption="done" facts={[{ label: 'Done so far', value: allDone, color: PC.em }, { label: 'Missed', value: allMissed, color: PC.rose }, { label: 'Left now', value: left, color: PC.tan }]} /></div>}
        chart={<ChartCard title="My last weeks" big={`${allDone}`} caption="tasks done so far" values={recent.map((w) => (w.cards.length ? Math.round((w.done / w.cards.length) * 100) : 0))} labels={recent.map((w) => weekLabel(w.week.startsOn))} empty="The trend shows after two weeks." />}
        papers={papers.map((c) => (
          <PersonPaper key={c.task.id} task={c.task} progress={c.progress} today={today} />
        ))}
      />
      {myMissed && (
        <section className="rounded-[1.75rem] bg-surface p-5 shadow-soft max-sm:rounded-[1.25rem] max-sm:p-3">
          <SmartTopicsMissed summary={myMissed} who="me" linkDays />
        </section>
      )}
    </div>
  )
}
