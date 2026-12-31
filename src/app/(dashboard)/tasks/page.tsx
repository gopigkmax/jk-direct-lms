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
import { dateInIst, isExamKind, weekLabel } from '@/modules/tasks/domain/task'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'
import { getMonthlyCards } from '@/modules/tasks/application/monthly-exam'
import { isExamSubject, monthOf } from '@/modules/tasks/domain/monthly-exam'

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
 * papers, each with its upload and its monthly exam (staff: check the papers, manage the exam). Staff see the class's numbers, or pick one student to see theirs.
 */
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ week?: string; student?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:view')) return <NotInYourRole what="weekly tasks" />
  const { week: weekId, student } = await searchParams
  const today = dateInIst(new Date())
  const notes = <AgentNotes place="tasks" label="Tasks" permission="task:view" />

  if (sessionCan(session, 'task:manage')) {
    const [board, everyExam] = await Promise.all([getStaffBoard(taskRepository, today), monthlyExamRepository.list()])
    const exams = everyExam.filter((e) => e.month === monthOf(today))
    const studentId = student && board.students.some((s) => s.id === student) ? student : null
    // The student's own join date, so staff see exactly what the student sees (no tasks from before they joined).
    const [studentWeeks, studentExams, studentMissed] = await Promise.all([
      studentId ? joinedOn(taskRepository, studentId).then((joined) => getStudentBoard(taskRepository, studentId, today, joined)) : null,
      studentId ? getMonthlyCards(monthlyExamRepository, studentId, today) : ({} as Awaited<ReturnType<typeof getMonthlyCards>>),
      studentId && sessionCan(session, 'smart-topic:manage') ? getMissedDays(programmeRepository, studentId, today) : null,
    ])
    const selected = board.weeks.find((w) => w.week.id === weekId) ?? board.weeks.find((w) => w.tag === 'this') ?? board.weeks[0]
    const studentWeek = studentWeeks?.find((w) => w.week.id === selected.week.id) ?? null
    const q = (wid: string) => `/tasks?week=${wid}${studentId ? `&student=${studentId}` : ''}`

    const toCheck = selected.summaries.reduce((n, s) => n + s.toCheck, 0)
    const allIn = selected.summaries.filter((s) => s.counts && s.students > 0 && s.handedIn === s.students).length
    const exam = selected.summaries.find((s) => s.task.kind === 'exam')
    const papers = selected.summaries.filter((s) => !isExamKind(s.task.kind))
    const card = (id: string) => studentWeek?.cards.find((c) => c.task.id === id)
    const examCard = exam && card(exam.task.id)
    // The share of the class's work handed in, week by week, up to this one.
    const history = board.weeks.filter((w) => w.tag !== 'next').slice(-8)
    const share = history.map((w) => (w.expected ? Math.round((w.handedIn / w.expected) * 100) : 0))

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
            const summary = sw ? `${sw.done}/${sw.total}` : waiting ? `${waiting} to check` : ''
            return (
              <WeekCard key={w.week.id} href={q(w.week.id)} startsOn={w.week.startsOn} tag={w.tag} selected={w.week.id === selected.week.id} summary={summary}>
                {sw
                  ? sw.cards.map((c) => <MarkDot key={c.task.id} kind={c.task.kind} mark={c.mark} />)
                  : w.summaries.map((s) => <ShareDot key={s.task.id} kind={s.task.kind} handedIn={s.handedIn} total={s.students} upcoming={s.task.opensOn > today || !s.counts} />)}
              </WeekCard>
            )
          })}
        </WeekRow>
        <WeekBoard
          exam={exam && (examCard ? <PersonExam task={exam.task} progress={examCard.progress} today={today} viewing={studentId ?? undefined} /> : <ClassExam s={exam} today={today} />)}
          ring={
            studentWeek ? (
              <RingCard title="This student" value={studentWeek.done} total={studentWeek.total} caption="done" facts={[{ label: 'Done', value: studentWeek.done, color: PC.em }, { label: 'Missed', value: studentWeek.cards.filter((c) => c.mark === 'missed').length, color: PC.rose }, { label: 'To do', value: studentWeek.cards.filter((c) => c.mark === 'open').length, color: PC.tan }]} />
            ) : (
              <RingCard title="This week" value={selected.handedIn} total={selected.expected} caption="handed in" facts={[{ label: 'To check', value: toCheck, color: PC.rose }, { label: 'All in', value: allIn, color: PC.em }, { label: 'Students', value: board.students.length, color: PC.sky }]} />
            )
          }
          chart={<ChartCard title="Class hand-ins" big={share.length ? `${share.at(-1)}%` : '–'} caption="this week, week by week" values={share} labels={history.map((w) => weekLabel(w.week.startsOn))} empty="The trend shows after two weeks." />}
          papers={papers.map((s) => {
            const c = card(s.task.id)
            return c ? <PersonPaper key={s.task.id} task={s.task} progress={c.progress} today={today} viewing={studentId ?? undefined} exam={isExamSubject(s.task.kind) ? studentExams[s.task.kind] : undefined} /> : <ClassPaper key={s.task.id} s={s} today={today} exam={exams.find((e) => e.subject === s.task.kind)} />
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
  const [weeks, monthly, myMissed] = await Promise.all([
    joinedOn(taskRepository, me).then((joined) => getStudentBoard(taskRepository, me, today, joined)),
    getMonthlyCards(monthlyExamRepository, me, today),
    sessionCan(session, 'smart-topic:view') ? getMissedDays(programmeRepository, me, today) : null,
  ])
  const selected = weeks.find((w) => w.week.id === weekId) ?? weeks.find((w) => w.tag === 'this') ?? weeks[weeks.length - 1]

  const thisWeek = weeks.find((w) => w.tag === 'this') ?? selected
  const left = thisWeek.cards.filter((c) => c.mark === 'open').length
  const recent = weeks.filter((w) => w.tag !== 'next').slice(-8)
  const allDone = weeks.reduce((n, w) => n + w.done, 0)
  const allMissed = weeks.reduce((n, w) => n + w.cards.filter((c) => c.mark === 'missed').length, 0)
  const exam = selected.cards.find((c) => c.task.kind === 'exam')
  const papers = selected.cards.filter((c) => !isExamKind(c.task.kind))

  return (
    <div className="space-y-3">
      <Heading week={weekLabel(selected.week.startsOn)}>
        <span className="rounded-full bg-surface px-4 py-2 text-[13px] font-bold shadow-soft max-sm:px-3 max-sm:py-1.5 max-sm:text-xs">{left ? `${left} ${left === 1 ? 'task' : 'tasks'} left this week` : 'All done this week'}</span>
      </Heading>
      {notes}
      <WeekRow>
        {[...weeks].reverse().map((w) => (
          <WeekCard key={w.week.id} href={`/tasks?week=${w.week.id}`} startsOn={w.week.startsOn} tag={w.tag} selected={w.week.id === selected.week.id} summary={`${w.done}/${w.total}`}>
            {w.cards.map((c) => (
              <MarkDot key={c.task.id} kind={c.task.kind} mark={c.mark} />
            ))}
          </WeekCard>
        ))}
      </WeekRow>
      <WeekBoard
        exam={exam && <PersonExam task={exam.task} progress={exam.progress} today={today} />}
        // A student's phone leaves the ring out: the week cards and the line at the top already say it.
        ring={<div className="grid max-sm:hidden"><RingCard title="Chosen week" value={selected.done} total={selected.total} caption="done" facts={[{ label: 'Done so far', value: allDone, color: PC.em }, { label: 'Missed', value: allMissed, color: PC.rose }, { label: 'Left now', value: left, color: PC.tan }]} /></div>}
        chart={<ChartCard title="My last weeks" big={`${allDone}`} caption="tasks done so far" values={recent.map((w) => (w.total ? Math.round((w.done / w.total) * 100) : 0))} labels={recent.map((w) => weekLabel(w.week.startsOn))} empty="The trend shows after two weeks." />}
        papers={papers.map((c) => (
          <PersonPaper key={c.task.id} task={c.task} progress={c.progress} today={today} exam={isExamSubject(c.task.kind) ? monthly[c.task.kind] : undefined} />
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
