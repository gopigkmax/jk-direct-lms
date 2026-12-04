import Link from 'next/link'
import { ArrowRight, CheckCircle2, Clock, FileText, HelpCircle, Lock, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { ACCENT, KindIcon, MarkDot, SHORT, ShareDot, StatusChip, WeekCard, WeekRow, whenLabel } from '@/components/tasks/task-bits'
import { Board, DateCard, Figure, ModuleHeader, SectionTitle } from '@/components/app-shell/module-ui'
import { TaskUploader } from '@/components/tasks/task-uploader'
import { StudentPicker } from '@/components/tasks/student-picker'
import { SmartTopicsMissed } from '@/components/tasks/smart-topics-missed'
import { getMissedDays } from '@/modules/mentorship/application/use-cases'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import {
  getStaffBoard,
  getStudentBoard,
  joinedOn,
  type StaffTaskSummary,
  type StudentBoardWeek,
  type TaskProgress,
} from '@/modules/tasks/application/use-cases'
import { STATUS_LABEL, TASK_KIND_INFO, dateInIst, shortDate, weekLabel, type WeeklyTaskEntity } from '@/modules/tasks/domain/task'

/**
 * Weekly tasks. Along the top, a slim card per week (past weeks, this week, next week) with four
 * circles: a tick when a task is done, a cross when it was missed. Below, the chosen week: the weekly
 * exam first (it is what shows a student's progress), then the three papers, each with its own Upload
 * button. Staff see the class's numbers, or pick one student to see theirs.
 */
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ week?: string; student?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:view')) return <NotInYourRole what="weekly tasks" />
  const { week: weekId, student } = await searchParams
  const today = dateInIst(new Date())
  const notes = <AgentNotes place="tasks" label="Tasks" permission="task:view" />

  if (sessionCan(session, 'task:manage')) {
    const board = await getStaffBoard(taskRepository, today)
    const studentId = student && board.students.some((s) => s.id === student) ? student : null
    // The student's own join date, so staff see exactly what the student sees (no tasks from before they joined).
    const studentWeeks = studentId ? await getStudentBoard(taskRepository, studentId, today, await joinedOn(taskRepository, studentId)) : null
    const studentMissed = studentId && sessionCan(session, 'smart-topic:manage') ? await getMissedDays(programmeRepository, studentId, today) : null
    const selected = board.weeks.find((w) => w.week.id === weekId) ?? board.weeks.find((w) => w.tag === 'this') ?? board.weeks[0]
    const studentWeek = studentWeeks?.find((w) => w.week.id === selected.week.id) ?? null
    const q = (wid: string) => `/tasks?week=${wid}${studentId ? `&student=${studentId}` : ''}`
    const exam = selected.summaries.find((s) => TASK_KIND_INFO[s.task.kind].mode === 'exam')
    const examCard = exam && studentWeek?.cards.find((c) => c.task.id === exam.task.id)

    const toCheck = selected.summaries.reduce((n, s) => n + s.toCheck, 0)
    const side = (
      <>
        <div>
          <p className="text-base font-extrabold">{studentWeek ? 'This student' : 'The class'} · {weekLabel(selected.week.startsOn)}</p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <Figure value={board.students.length} label="Students" tone="violet" />
            <Figure value={toCheck} label="To check" tone={toCheck ? 'rose' : 'slate'} />
            <Figure value={selected.summaries.filter((s) => s.students > 0 && s.handedIn === s.students).length} label="All in" tone="green" />
          </div>
        </div>
        {studentMissed && <SmartTopicsMissed summary={studentMissed} who="student" linkDays={false} />}
        <div>
          <p className="mb-2 text-base font-extrabold">Handed in</p>
          <ul className="space-y-2.5">
            {selected.summaries.map((s) => {
              const pct = s.students ? Math.round((s.handedIn / s.students) * 100) : 0
              return (
                <li key={s.task.id}>
                  <Link href={`/tasks/${s.task.id}`} className="block rounded-xl px-1 py-1 transition hover:bg-[#F7F8FC]">
                    <span className="flex items-center gap-2.5">
                      <KindIcon kind={s.task.kind} className="size-8" />
                      <span className="min-w-0 flex-1 truncate text-sm font-bold">{SHORT[s.task.kind]}</span>
                      {s.toCheck > 0 && <span className="rounded-full bg-[#FFF2D4] px-2 py-0.5 text-[11px] font-extrabold text-[#7a5a00]">{s.toCheck} to check</span>}
                      <span className="text-sm font-extrabold tabular-nums">
                        {s.handedIn}
                        <span className="font-semibold text-muted-foreground">/{s.students}</span>
                      </span>
                    </span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#EEF0F5]">
                      <span className={cn('block h-full rounded-full', ACCENT[s.task.kind].bar)} style={{ width: `${pct}%` }} />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      </>
    )
    return (
      <div>
        <ModuleHeader
          href="/tasks"
          title="Weekly tasks"
          right={
            <>
              <StudentPicker students={board.students.map((s) => ({ id: s.id, name: s.name ?? s.email }))} selected={studentId} weekId={selected.week.id} />
              <DateCard date={new Date()} tone="violet" sub={toCheck ? `${toCheck} papers to check` : 'Nothing to check'} />
            </>
          }
        />
        {notes}
        <Board side={side}>
        <WeekRow>
          {[...board.weeks].reverse().map((w) => {
            const sw = studentWeeks?.find((x) => x.week.id === w.week.id)
            const toCheck = w.summaries.reduce((n, s) => n + s.toCheck, 0)
            const summary = sw ? `${sw.done}/${sw.cards.length}` : toCheck ? `${toCheck} to check` : ''
            return (
              <WeekCard key={w.week.id} href={q(w.week.id)} startsOn={w.week.startsOn} tag={w.tag} selected={w.week.id === selected.week.id} summary={summary}>
                {sw
                  ? sw.cards.map((c) => <MarkDot key={c.task.id} kind={c.task.kind} mark={c.mark} />)
                  : w.summaries.map((s) => <ShareDot key={s.task.id} kind={s.task.kind} handedIn={s.handedIn} total={s.students} upcoming={s.task.opensOn > today} />)}
              </WeekCard>
            )
          })}
        </WeekRow>

        {exam && (
          <Section title="Weekly exam">
            {examCard ? <ExamBlock task={exam.task} progress={examCard.progress} today={today} staffView /> : <StaffExamBlock s={exam} today={today} />}
          </Section>
        )}

        <Section title="Papers to upload">
          <div className="grid gap-2.5 sm:gap-4 md:grid-cols-3">
            {selected.summaries
              .filter((s) => TASK_KIND_INFO[s.task.kind].mode === 'upload')
              .map((s) => {
                const card = studentWeek?.cards.find((c) => c.task.id === s.task.id)
                return card ? (
                  <PaperCard key={s.task.id} task={s.task} progress={card.progress} today={today} link={card.progress.fileCount ? { href: `/tasks/${s.task.id}?student=${studentId}`, label: 'Review' } : null} />
                ) : (
                  <StaffPaperCard key={s.task.id} s={s} today={today} />
                )
              })}
          </div>
        </Section>
        </Board>
      </div>
    )
  }

  const me = session.user?.id
  if (!me) return <NotInYourRole what="weekly tasks" />
  const weeks = await getStudentBoard(taskRepository, me, today, await joinedOn(taskRepository, me))
  const myMissed = sessionCan(session, 'smart-topic:view') ? await getMissedDays(programmeRepository, me, today) : null
  const selected = weeks.find((w) => w.week.id === weekId) ?? weeks.find((w) => w.tag === 'this') ?? weeks[weeks.length - 1]

  const thisWeek = weeks.find((w) => w.tag === 'this') ?? selected
  const left = thisWeek.cards.filter((c) => c.mark === 'open').length
  const recent = weeks.filter((w) => w.tag !== 'next').slice(-6)
  const allDone = weeks.reduce((n, w) => n + w.done, 0)
  const allMissed = weeks.reduce((n, w) => n + w.cards.filter((c) => c.mark === 'missed').length, 0)
  const side = (
    <>
      <div className="flex items-center gap-4">
        <Ring done={selected.done} total={selected.cards.length} />
        <div>
          <p className="text-base font-extrabold">{weekLabel(selected.week.startsOn)}</p>
          <p className="text-xs font-semibold text-muted-foreground">
            {selected.done} of {selected.cards.length} done
          </p>
        </div>
      </div>
      <ul className="space-y-1.5">
        {selected.cards.map((c) => (
          <li key={c.task.id}>
            <Link href={`/tasks/${c.task.id}`} className="flex items-center gap-2.5 rounded-xl px-1 py-1.5 transition hover:bg-[#F7F8FC]">
              <MarkDot kind={c.task.kind} mark={c.mark} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{SHORT[c.task.kind]}</span>
                <span className="block truncate text-[11.5px] text-muted-foreground">{whenLabel(c.task, today)}</span>
              </span>
              <StatusChip status={c.progress.status} className="px-2 py-0.5 text-[11px]" />
            </Link>
          </li>
        ))}
      </ul>
      <div>
        <p className="mb-2 text-base font-extrabold">My weeks</p>
        <div className="grid grid-cols-3 gap-1.5">
          <Figure value={allDone} label="Done" tone="violet" />
          <Figure value={allMissed} label="Missed" tone="rose" />
          <Figure value={left} label="Left now" tone="slate" />
        </div>
        <div className="mt-3 flex h-16 items-end gap-1.5" aria-label="Tasks done in recent weeks">
          {recent.map((w) => (
            <span key={w.week.id} className="flex flex-1 flex-col items-center gap-1" title={`${weekLabel(w.week.startsOn)}: ${w.done} of ${w.cards.length}`}>
              <span className={cn('w-full rounded-md', w.week.id === selected.week.id ? 'bg-[#6a46c8]' : 'bg-[#DCD3F5]')} style={{ height: `${Math.max(6, (w.done / Math.max(1, w.cards.length)) * 48)}px` }} />
              <span className="text-[10px] font-bold text-muted-foreground tabular-nums">{w.done}</span>
            </span>
          ))}
        </div>
      </div>
      {myMissed && <SmartTopicsMissed summary={myMissed} who="me" linkDays />}
    </>
  )

  return (
    <div>
      <ModuleHeader href="/tasks" title="Weekly tasks" right={<DateCard date={new Date()} tone="violet" sub={left ? `${left} ${left === 1 ? 'task' : 'tasks'} left this week` : 'All done this week'} />} />
      {notes}
      <Board side={side}>
        <WeekRow>
          {[...weeks].reverse().map((w) => (
            <WeekCard key={w.week.id} href={`/tasks?week=${w.week.id}`} startsOn={w.week.startsOn} tag={w.tag} selected={w.week.id === selected.week.id} summary={`${w.done}/${w.cards.length}`}>
              {w.cards.map((c) => (
                <MarkDot key={c.task.id} kind={c.task.kind} mark={c.mark} />
              ))}
            </WeekCard>
          ))}
        </WeekRow>
        <StudentWeekView w={selected} today={today} />
      </Board>
    </div>
  )
}

/** This week as a ring: tasks done of the week's tasks. */
function Ring({ done, total }: { done: number; total: number }) {
  const r = 26
  const c = 2 * Math.PI * r
  const frac = total ? done / total : 0
  return (
    <span className="relative flex size-16 shrink-0 items-center justify-center">
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" stroke="var(--jk-violet-soft)" strokeWidth="7" />
        {frac > 0 && <circle cx="32" cy="32" r={r} fill="none" stroke="#6a46c8" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />}
      </svg>
      <span className="text-sm font-black tabular-nums">
        {done}/{total}
      </span>
    </span>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <SectionTitle title={title} />
      {children}
    </section>
  )
}

function StudentWeekView({ w, today }: { w: StudentBoardWeek; today: string }) {
  const papers = w.cards.filter((c) => TASK_KIND_INFO[c.task.kind].mode === 'upload')
  const exam = w.cards.find((c) => TASK_KIND_INFO[c.task.kind].mode === 'exam')
  return (
    <>
      {exam && (
        <Section title="Weekly exam">
          <ExamBlock task={exam.task} progress={exam.progress} today={today} />
        </Section>
      )}
      <Section title="Papers to upload">
        <div className="grid gap-2.5 sm:gap-4 md:grid-cols-3">
          {papers.map((c) => (
            <PaperCard key={c.task.id} task={c.task} progress={c.progress} today={today} canUpload link={c.progress.fileCount ? { href: `/tasks/${c.task.id}`, label: 'View' } : null} />
          ))}
        </div>
      </Section>
    </>
  )
}

// ── a paper (current affairs, maths, vocabulary) ─────────────────────────────

const cardBase =
  'group relative flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_#e6e8f0,0_10px_28px_-20px_rgba(20,21,59,0.35)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_#d6cdf3,0_14px_30px_-16px_rgba(106,70,200,0.35)]'
const ghostBtn = 'inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-full bg-[#EEF0F8] px-3.5 text-sm font-bold hover:bg-[#E3E6F2]'

function PaperTitle({ task, today }: { task: WeeklyTaskEntity; today: string }) {
  return (
    <>
      <Link href={`/tasks/${task.id}`} className="block font-semibold leading-snug hover:underline">
        {task.title}
      </Link>
      <p className="mt-0.5 flex items-center gap-1 text-xs text-[#14153b]/65">
        <Clock className="size-3 shrink-0" aria-hidden /> {whenLabel(task, today)}
      </p>
    </>
  )
}


/** Card top on tablets and up: a soft wash of the task's colour, icon and status, then title and due day. */
function PaperTop({ task, today, right }: { task: WeeklyTaskEntity; today: string; right: React.ReactNode }) {
  const a = ACCENT[task.kind]
  return (
    <div className={cn('relative bg-linear-to-br to-white px-4 pt-4 pb-3', a.wash)}>
      <span className={cn('pointer-events-none absolute -top-8 -right-8 size-24 rounded-full opacity-10', a.solid)} aria-hidden />
      <div className="relative flex items-start justify-between gap-2">
        <KindIcon kind={task.kind} solid className="shadow-sm" />
        {right}
      </div>
      <div className="relative mt-3">
        <PaperTitle task={task} today={today} />
      </div>
    </div>
  )
}

/**
 * The same paper on a phone: ONE row — icon, title with its due day and state under it, and the
 * action as a round button on the right. Three of them fit in the space one tall card took.
 */
function PhoneRow({ task, today, sub, action }: { task: WeeklyTaskEntity; today: string; sub: React.ReactNode; action: React.ReactNode }) {
  const a = ACCENT[task.kind]
  return (
    <div className={cn('relative flex items-center gap-3 bg-linear-to-r to-white to-60% p-3 md:hidden', a.wash)}>
      <KindIcon kind={task.kind} solid className="size-10 shadow-sm" />
      <div className="min-w-0 flex-1">
        <Link href={`/tasks/${task.id}`} className="block truncate text-[15px] font-semibold leading-snug">
          {task.title}
        </Link>
        <p className="mt-0.5 truncate text-xs text-[#14153b]/65">
          {whenLabel(task, today)}
          {sub}
        </p>
      </div>
      {action}
    </div>
  )
}

const roundBtn = 'flex size-10 shrink-0 items-center justify-center rounded-full'

function PaperCard({ task, progress, today, canUpload = false, link }: { task: WeeklyTaskEntity; progress: TaskProgress; today: string; canUpload?: boolean; link: { href: string; label: string } | null }) {
  const a = ACCENT[task.kind]
  const uploadable = canUpload && progress.status !== 'upcoming' && progress.status !== 'done'
  const files = progress.fileCount ? `${progress.fileCount} ${progress.fileCount === 1 ? 'file' : 'files'}` : null
  const remark = progress.review?.remark ? (
    <p className={cn('rounded-lg px-3 py-2 text-xs', progress.review.status === 'redo' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800')}>{progress.review.remark}</p>
  ) : null

  const phoneAction = uploadable ? (
    <TaskUploader
      taskId={task.id}
      iconOnly
      label={progress.fileCount ? 'Add pages' : 'Upload'}
      buttonClassName={cn(roundBtn, 'text-white shadow-sm disabled:opacity-60', a.solid)}
    />
  ) : progress.status === 'upcoming' ? (
    <span className={cn(roundBtn, 'bg-muted text-muted-foreground')} aria-label={`Opens ${shortDate(task.opensOn)}`}>
      <Lock className="size-4" aria-hidden />
    </span>
  ) : link ? (
    <Link href={link.href} className={cn(roundBtn, 'border border-border bg-white')} aria-label={link.label}>
      <ArrowRight className="size-4" aria-hidden />
    </Link>
  ) : null

  return (
    <article className={cardBase}>
      <PhoneRow
        task={task}
        today={today}
        action={phoneAction}
        sub={
          <>
            {' · '}
            <span className={cn('font-semibold', progress.status === 'done' ? 'text-emerald-700' : progress.status === 'redo' || progress.status === 'overdue' ? 'text-red-600' : a.text)}>
              {STATUS_LABEL[progress.status]}
            </span>
            {files && ` · ${files}`}
          </>
        }
      />
      {remark && <div className="px-3 pb-3 md:hidden">{remark}</div>}

      <div className="hidden h-full flex-col md:flex">
        <PaperTop task={task} today={today} right={<StatusChip status={progress.status} />} />
        <div className="flex flex-wrap gap-1.5 px-4 pt-1">
          <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-semibold', a.soft, a.text)}>{task.target ? `${task.target} questions` : 'Any length'}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-[#14153b]/70">
            <FileText className="size-3" aria-hidden />
            {files ? `${files} sent` : 'Photo or PDF'}
          </span>
        </div>
        {remark && <div className="mx-4 mt-3">{remark}</div>}
        <div className="mt-auto flex items-center gap-2 p-4">
          {uploadable ? (
            <div className="flex-1">
              <TaskUploader
                taskId={task.id}
                label={progress.fileCount ? 'Add pages' : 'Upload'}
                buttonClassName={cn('inline-flex h-10 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60', a.solid)}
              />
            </div>
          ) : (
            <span className="flex flex-1 items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              {progress.status === 'upcoming' ? (
                <>
                  <Lock className="size-3.5" aria-hidden /> Opens {shortDate(task.opensOn)}
                </>
              ) : progress.status === 'done' ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <CheckCircle2 className="size-4" aria-hidden /> Checked
                </span>
              ) : null}
            </span>
          )}
          {link && (
            <Link href={link.href} className={ghostBtn}>
              {link.label} <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}

function StaffPaperCard({ s, today }: { s: StaffTaskSummary; today: string }) {
  const a = ACCENT[s.task.kind]
  const pct = s.students ? Math.round((s.handedIn / s.students) * 100) : 0
  return (
    <article className={cardBase}>
      <PhoneRow
        task={s.task}
        today={today}
        sub={
          <>
            {` · ${s.handedIn}/${s.students} in`}
            {s.toCheck > 0 && <span className="font-semibold text-[#6b4f00]">{` · ${s.toCheck} to check`}</span>}
          </>
        }
        action={
          <Link href={`/tasks/${s.task.id}`} className={cn(roundBtn, s.toCheck > 0 ? cn(a.solid, 'text-white') : 'border border-border bg-white')} aria-label={s.toCheck > 0 ? 'Check papers' : 'Open'}>
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        }
      />
      <div className="h-1 bg-muted md:hidden">
        <div className={cn('h-full', a.bar)} style={{ width: `${pct}%` }} />
      </div>

      <div className="hidden h-full flex-col md:flex">
        <PaperTop
          task={s.task}
          today={today}
          right={s.toCheck > 0 ? <span className="rounded-full bg-[#f2b705]/35 px-2.5 py-1 text-xs font-semibold text-[#6b4f00]">{s.toCheck} to check</span> : null}
        />
        <div className="px-4 pt-2">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">Handed in</span>
            <span className="font-bold">
              {s.handedIn}
              <span className="font-medium text-muted-foreground">/{s.students}</span>
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
            <div className={cn('h-full rounded-full', a.bar)} style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="mt-auto p-4">
          <Link
            href={`/tasks/${s.task.id}`}
            className={cn('inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full text-sm font-semibold', s.toCheck > 0 ? cn(a.solid, 'text-white hover:brightness-110') : 'border border-border hover:bg-muted')}
          >
            {s.toCheck > 0 ? 'Check papers' : 'Open'} <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  )
}


// ── the weekly exam: its own block, first on the page ────────────────────────

function ExamShell({ task, today, children, aside }: { task: WeeklyTaskEntity; today: string; children: React.ReactNode; aside: React.ReactNode }) {
  return (
    <article className="overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_#e3dcf6,0_14px_32px_-20px_rgba(106,70,200,0.5)]">
      <div className="flex flex-col sm:flex-row">
        <div className="relative flex flex-1 items-center gap-3.5 overflow-hidden sm:gap-4 bg-linear-to-br from-[#eee8fb] via-[#f5f1fd] to-white p-4 sm:p-6">
          <span className="pointer-events-none absolute -top-12 -left-10 size-36 rounded-full bg-[#6a46c8]/10" aria-hidden />
          <span className="pointer-events-none absolute -right-6 -bottom-14 size-32 rounded-full bg-[#f2b705]/15" aria-hidden />
          <KindIcon kind="exam" solid className="relative size-12 rounded-2xl shadow-md sm:size-16 [&_svg]:size-6 sm:[&_svg]:size-8" />
          <div className="relative min-w-0">
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#6a46c8] uppercase">Shows your progress</p>
            <p className="text-lg leading-tight font-bold sm:text-xl">Weekly exam</p>
            <p className="mt-0.5 flex items-center gap-1 text-sm text-[#14153b]/70">
              <Clock className="size-3.5" aria-hidden /> {whenLabel(task, today)} · {task.durationMinutes ?? 30} min
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5 sm:mt-2.5">{children}</div>
          </div>
        </div>
        <div className="flex items-center justify-center border-t border-[#6a46c8]/15 p-3.5 sm:w-64 sm:border-t-0 sm:border-l sm:p-5">{aside}</div>
      </div>
      {task.note && (
        <p className="border-t border-[#6a46c8]/15 bg-white px-4 py-2.5 text-sm sm:px-6 sm:py-3">
          <span className="font-semibold text-[#6a46c8]">Portions </span>
          {task.note}
        </p>
      )}
    </article>
  )
}

const chip = 'inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#6a46c8] ring-1 ring-[#6a46c8]/15'
const examBtn = 'inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#6a46c8] px-5 text-sm font-semibold text-white shadow-[0_6px_16px_-6px_rgba(106,70,200,0.7)] transition hover:brightness-110'

function ExamBlock({ task, progress, today, staffView = false }: { task: WeeklyTaskEntity; progress: TaskProgress; today: string; staffView?: boolean }) {
  const s = progress.status
  let aside: React.ReactNode
  if (progress.score) {
    const pct = progress.score.total ? Math.round((progress.score.score / progress.score.total) * 100) : 0
    aside = (
      // Phones: score and "See answers" side by side. Wider: stacked and centred.
      <div className="flex w-full items-center justify-between gap-3 sm:flex-col sm:justify-center sm:gap-0 sm:text-center">
        <div className="flex items-center gap-2.5 sm:flex-col sm:gap-0">
          <p className="inline-flex items-center gap-2 text-3xl font-bold tracking-tight sm:text-4xl">
            <Trophy className="size-6 text-[#f2b705] sm:size-7" aria-hidden />
            {pct}%
          </p>
          <p className="text-xs text-muted-foreground">
            {progress.score.score}/{progress.score.total} marks
          </p>
        </div>
        {!staffView && (
          <Link href={`/tasks/${task.id}`} className="inline-flex h-10 items-center gap-1 rounded-full px-1 text-sm font-semibold text-[#6a46c8] sm:mt-1 sm:h-auto">
            See answers <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
    )
  } else if (staffView) {
    aside = <StatusChip status={s} />
  } else if (s === 'open' || s === 'due_today' || s === 'in_progress') {
    aside = (
      <Link href={`/tasks/${task.id}`} className={examBtn}>
        {s === 'in_progress' ? 'Continue exam' : 'Start exam'} <ArrowRight className="size-4" aria-hidden />
      </Link>
    )
  } else {
    aside = (
      <div className="text-center">
        <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-[#eee8fb] text-[#6a46c8]">
          <Lock className="size-5" aria-hidden />
        </span>
        <p className="mt-2 text-sm font-semibold">{s === 'missed' ? 'Missed' : `Opens ${shortDate(task.opensOn)}`}</p>
      </div>
    )
  }
  return (
    <ExamShell task={task} today={today} aside={aside}>
      <span className={chip}>One attempt</span>
      <span className={chip}>Multiple choice</span>
    </ExamShell>
  )
}

function StaffExamBlock({ s, today }: { s: StaffTaskSummary; today: string }) {
  return (
    <ExamShell
      task={s.task}
      today={today}
      aside={
        <div className="w-full space-y-3">
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-[#eee8fb]/70 py-2">
              <p className="text-lg font-bold">
                {s.handedIn}/{s.students}
              </p>
              <p className="text-[11px] text-muted-foreground">sat</p>
            </div>
            <div className="rounded-xl bg-[#eee8fb]/70 py-2">
              <p className="text-lg font-bold">{s.averagePercent !== null ? `${s.averagePercent}%` : '—'}</p>
              <p className="text-[11px] text-muted-foreground">average</p>
            </div>
          </div>
          <Link href={`/tasks/${s.task.id}`} className={examBtn}>
            Manage exam <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      }
    >
      <span className={cn(chip, !s.questionCount && 'bg-red-50 text-red-700 ring-red-200')}>
        <HelpCircle className="size-3" aria-hidden /> {s.questionCount ? `${s.questionCount} questions` : 'No questions yet'}
      </span>
    </ExamShell>
  )
}
