import Link from 'next/link'
import { after } from 'next/server'
import { ArrowLeft, ArrowRight, CalendarDays, Camera, CheckCircle2, Upload, ChevronRight, Clock, FileText, Hourglass, Inbox, ListChecks, Lock, PenLine, RotateCcw, Trophy, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { onColour } from '@/lib/readable'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { card } from '@/components/app-shell/module-ui'
import {
  Avatar,
  Countdown,
  DateTrack,
  DetailHero,
  EmptyState,
  FilterTabs,
  HeroChip,
  MiniBars,
  RingCard,
  ScorePill,
  SideBlock,
  SplitBar,
  StatTile,
  Steps,
  Window,
  type StepState,
} from '@/components/app-shell/detail-ui'
import { ACCENT, KindIcon, StatusChip, whenLabel } from '@/components/tasks/task-bits'
import { FilePages } from '@/components/tasks/file-pages'
import { TaskUploader } from '@/components/tasks/task-uploader'
import { ExamResult, ExamRunner, StartExam } from '@/components/tasks/task-exam'
import { DeleteQuestionButton, QuestionForm, ReviewForm, TaskSettingsForm } from '@/components/tasks/staff-forms'
import { EditQuestionButton } from '@/components/exam-papers/question-editor'
import { QuestionPaperImport } from '@/components/exam-papers/question-paper-import'
import { ExamPapersList } from '@/components/tasks/exam-papers-list'
import { translateExamsInBackground } from '@/modules/tasks/infrastructure/background-translation'
import { mlOf, needsMalayalam } from '@/modules/tasks/application/translate-questions'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { LOOSE_QUESTIONS, getStaffTask, getStudentExam, getStudentTask, getSubmissionForReview, type TaskProgress } from '@/modules/tasks/application/use-cases'
import type { TaskWithWeek } from '@/modules/tasks/application/ports'
import { ExamLine, ManageExamButton, TakeExamButton } from '@/components/monthly-exams/monthly-card'
import { isExamSubject } from '@/modules/tasks/domain/monthly-exam'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'
import { getMonthlyCards } from '@/modules/tasks/application/monthly-exam'
import { TaskNotFoundError, dateInIst, defaultTaskBrief, daysBetween, isExamKind, isHandedIn, shortDate, weekLabel } from '@/modules/tasks/domain/task'
import { bucketOf, classCounts, dateProgress, matchesFilter, nextToCheck, parseClassFilter, scoreBands, type ClassFilter } from '@/modules/tasks/domain/class-view'

/* A literal mid blue: it gets an alpha suffix below, and reads on both themes. */
const GREEN = '#3b6fd4'
const GOLD = '#f2b705'
const RED = '#f0507b'
const GREY = '#cad0da'

export default async function TaskPage({ params, searchParams }: { params: Promise<{ taskId: string }>; searchParams: Promise<{ student?: string; show?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:view')) return <NotInYourRole what="weekly tasks" />
  const { taskId } = await params
  const { student, show } = await searchParams
  const today = dateInIst(new Date())

  const me = session.user?.id
  const view = sessionCan(session, 'task:manage')
    ? student
      ? StaffReview({ taskId, studentId: student, today })
      : StaffTask({ taskId, today, filter: parseClassFilter(show) })
    : me
      ? StudentTask({ taskId, me, today })
      : Promise.resolve(null)
  const page = await view.catch((e: unknown) => {
    if (e instanceof TaskNotFoundError) return null
    throw e
  })
  return page ?? <Gone />
}

function Gone() {
  return (
    <div className={cn(card, 'mx-auto max-w-md p-6 text-center')}>
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#ebeef4] text-[#606774]">
        <Lock className="size-6" aria-hidden />
      </span>
      <p className="mt-3 font-semibold">This task is not available</p>
      <Link href="/tasks" className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-night px-4 text-sm font-bold text-on-night">
        <ArrowLeft className="size-4" aria-hidden /> Back to tasks
      </Link>
    </div>
  )
}

// ── shared ───────────────────────────────────────────────────────────────────

const isExamTask = (task: TaskWithWeek) => isExamKind(task.kind)

/** The task's hero: its sticker, week, title, due day, and a few facts along the bottom. */
function TaskHero({ task, back, today, right, slim }: { task: TaskWithWeek; back: { href: string; label: string }; today: string; right?: React.ReactNode; slim?: boolean }) {
  const exam = isExamTask(task)
  const facts = exam
    ? [
        { icon: Clock, text: `${task.durationMinutes ?? 30} minutes` },
        { icon: Lock, text: 'One attempt' },
        { icon: ListChecks, text: 'Multiple choice' },
      ]
    : [
        { icon: ListChecks, text: task.target ? `${task.target} questions + answers` : 'Any number of questions' },
        { icon: PenLine, text: 'Handwritten' },
        { icon: FileText, text: 'Photo or PDF' },
      ]
  return (
    <>
      <DetailHero
        back={back}
        hex={ACCENT[task.kind].ring}
        art={<KindIcon kind={task.kind} className={slim ? 'size-9' : 'size-12 sm:size-14'} />}
        eyebrow={`Weekly tasks · ${weekLabel(task.week.startsOn)}`}
        title={task.title}
        sub={
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden /> {whenLabel(task, today)}
          </span>
        }
        right={right}
        chips={
          slim
            ? undefined
            : facts.map((f) => (
                <HeroChip key={f.text} icon={f.icon}>
                  {f.text}
                </HeroChip>
              ))
        }
      />
      <AgentNotes place="task" id={task.id} label={`${task.title} · ${weekLabel(task.week.startsOn)}`} kindLabel="Task" permission="task:view" />
    </>
  )
}

/** Opens → due, with today on the track and the days left above it. */
function TaskDates({ task, today }: { task: TaskWithWeek; today: string }) {
  const { fraction, daysLeft } = dateProgress(task.opensOn, task.dueOn, today)
  const before = daysBetween(today, task.opensOn) > 0
  const label = before ? 'Not open yet' : daysLeft > 1 ? `${daysLeft} days left` : daysLeft === 1 ? '1 day left' : daysLeft === 0 ? (isExamTask(task) ? 'Closes today' : 'Due today') : 'Closed'
  return (
    <DateTrack
      hex={daysLeft < 0 ? '#999fab' : ACCENT[task.kind].ring}
      fraction={fraction}
      todayLabel={label}
      start={{ label: before && isExamTask(task) ? 'Opens by' : 'Opens', date: shortDate(task.opensOn) }}
      end={{ label: isExamTask(task) ? 'Closes' : 'Due', date: shortDate(task.dueOn) }}
    />
  )
}

// ── student ──────────────────────────────────────────────────────────────────

async function StudentTask({ taskId, me, today }: { taskId: string; me: string; today: string }) {
  const { task, progress, files } = await getStudentTask(taskRepository, taskId, me, today)
  const back = { href: `/tasks?week=${task.week.id}`, label: 'Tasks' }
  const hex = ACCENT[task.kind].ring
  const daysLeft = daysBetween(today, task.dueOn)
  const waiting = !isHandedIn(progress.status) && progress.status !== 'upcoming' && progress.status !== 'missed' && progress.status !== 'no_questions' && progress.status !== 'overdue'
  const right = waiting && daysLeft >= 0 ? <Countdown days={daysLeft} hex={hex} label={whenLabel(task, today)} /> : <StatusChip status={progress.status} className="px-3 py-1.5 text-sm" />

  if (isExamTask(task)) {
    const exam = await getStudentExam(taskRepository, taskId, me, new Date())
    const running = exam.state === 'running'
    return (
      <div className={cn(running && 'mx-auto max-w-5xl')}>
        <TaskHero task={task} back={back} today={today} right={running ? undefined : right} slim={running} />
        {exam.state === 'running' ? (
          <ExamRunner endpoint={`/api/tasks/${task.id}/exam`} storageKey={`task-exam:${task.id}`} title={task.title} questions={exam.questions} secondsLeft={exam.secondsLeft} />
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4">
              {exam.state === 'done' && <ExamResult result={exam.result} />}
              {exam.state === 'ready' && (
                <Window title="Ready when you are" hex={hex}>
                  <StartExam endpoint={`/api/tasks/${task.id}/exam`} questionCount={exam.questionCount} minutes={task.durationMinutes ?? 30} />
                </Window>
              )}
              {(exam.state === 'upcoming' || exam.state === 'missed' || exam.state === 'not_ready') && (
                <EmptyState
                  className="bg-surface"
                  art={<span className="flex size-12 items-center justify-center rounded-2xl" style={{ background: exam.state === 'missed' ? '#999fab' : hex, color: exam.state === 'missed' ? '#fff' : onColour(hex) }}>{exam.state === 'missed' ? <Lock className="size-6" aria-hidden /> : <Hourglass className="size-6" aria-hidden />}</span>}
                  title={exam.state === 'upcoming' ? whenLabel(task, today) : exam.state === 'missed' ? 'This exam has closed' : daysLeft < 0 ? 'This exam was not held' : 'Questions coming soon'}
                  sub={exam.state === 'upcoming' ? `${task.durationMinutes ?? 30} minutes, one attempt` : undefined}
                />
              )}
            </div>
            <div className="min-w-0 space-y-4">
              {task.note && (
                <Window title="Portions covered" hex={hex}>
                  <p className="text-sm whitespace-pre-line">{task.note}</p>
                </Window>
              )}
              <Window title="Dates" hex={hex}>
                <TaskDates task={task} today={today} />
              </Window>
            </div>
          </div>
        )}
      </div>
    )
  }

  const monthly = isExamSubject(task.kind) ? (await getMonthlyCards(monthlyExamRepository, me, today))[task.kind] : undefined
  const locked = progress.review?.status === 'checked'
  const opened = progress.status !== 'upcoming'
  const pages = files.reduce((n, f) => n + f.pageCount, 0)
  return (
    <div>
      <TaskHero task={task} back={back} today={today} right={right} />
      {monthly && (
        <div className={cn(card, 'mb-4 flex flex-wrap items-center gap-3 p-3 sm:p-4')}>
          <div className="min-w-0 flex-1 max-sm:basis-full">
            <ExamLine card={monthly} />
          </div>
          <div className="flex w-44 max-sm:w-full">
            <TakeExamButton card={monthly} />
          </div>
        </div>
      )}
      {progress.review && (
        <div className={cn('mb-4 flex gap-3 rounded-2xl p-4 ring-1', progress.review.status === 'redo' ? 'bg-red-50 ring-red-200' : 'bg-emerald-50 ring-emerald-200')}>
          <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl text-white', progress.review.status === 'redo' ? 'bg-red-500' : 'bg-emerald-600')}>
            {progress.review.status === 'redo' ? <RotateCcw className="size-5" aria-hidden /> : <CheckCircle2 className="size-5" aria-hidden />}
          </span>
          <div className="min-w-0">
            <p className="font-semibold">{progress.review.status === 'redo' ? 'Your teacher asked for a redo' : 'Checked by your teacher'}</p>
            {progress.review.remark && <p className="mt-0.5 text-sm">“{progress.review.remark}”</p>}
          </div>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_20rem]">
        <Window title="What to write" hex={hex} right={task.note ? 'From your teacher' : undefined}>
          <p className="text-[15px] leading-relaxed font-semibold whitespace-pre-line text-[#1a1f2b]">{task.note || defaultTaskBrief(task)}</p>
          <ol className="mt-4 grid gap-2">
            {[
              { icon: PenLine, text: 'Write it by hand on paper' },
              { icon: Camera, text: 'Photograph each page, or make one PDF' },
              { icon: Upload, text: `Upload it here ${task.dueOn === today ? 'today' : `by ${shortDate(task.dueOn)}`}` },
            ].map((s, i) => (
              <li key={s.text} className="flex items-center gap-2.5 rounded-xl bg-[#f4f8f6] px-3 py-2.5 text-[13px] font-semibold">
                <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', ACCENT[task.kind].soft, ACCENT[task.kind].text)}>
                  <s.icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="st-num mr-1 text-[#898f9c]">{i + 1}.</span>
                  {s.text}
                </span>
              </li>
            ))}
          </ol>
        </Window>

        <Window title="Your pages" hex={hex} right={pages ? `${pages} ${pages === 1 ? 'page' : 'pages'}` : undefined}>
          {files.length > 0 ? (
            <FilePages files={files} removable={!locked} />
          ) : (
            <EmptyState
              art={
                <span className={cn('flex size-12 items-center justify-center rounded-2xl', ACCENT[task.kind].soft, ACCENT[task.kind].text)}>
                  <FileText className="size-6" aria-hidden />
                </span>
              }
              title={opened ? 'Nothing uploaded yet' : `Opens ${shortDate(task.opensOn)}`}
              sub={opened ? 'Your pages will show here once you upload them.' : undefined}
            />
          )}
          {opened && !locked && (
            <div className="mt-4">
              <TaskUploader taskId={task.id} label={files.length ? 'Add more pages' : 'Upload pages'} />
            </div>
          )}
        </Window>

        <div className={cn(card, 'min-w-0 space-y-5 p-5 lg:col-span-2 xl:col-span-1')}>
          <SideBlock title="Your progress">
            <Steps hex={hex} steps={journey(task, progress, files.length, today)} />
          </SideBlock>
          <SideBlock title="Dates">
            <TaskDates task={task} today={today} />
          </SideBlock>
        </div>
      </div>
    </div>
  )
}

/** A student's way through an upload task, as steps. */
function journey(task: TaskWithWeek, p: TaskProgress, fileCount: number, today: string): { label: string; sub?: React.ReactNode; state: StepState }[] {
  const opened = p.status !== 'upcoming'
  const handed = isHandedIn(p.status)
  return [
    { label: 'Task opens', sub: shortDate(task.opensOn), state: opened ? 'done' : 'now' },
    {
      label: 'Upload your pages',
      sub: fileCount ? `${fileCount} ${fileCount === 1 ? 'file' : 'files'} sent` : p.status === 'overdue' ? 'Overdue: you can still send it late' : whenLabel(task, today),
      state: !opened ? 'todo' : fileCount > 0 && p.status !== 'redo' ? 'done' : p.status === 'overdue' ? 'bad' : 'now',
    },
    { label: 'Handed in', sub: p.status === 'late' ? 'After the due day' : undefined, state: handed ? 'done' : 'todo' },
    {
      label: 'Checked by your teacher',
      sub: p.status === 'redo' ? 'Redo asked' : p.status === 'done' ? 'All done' : undefined,
      state: p.status === 'done' ? 'done' : p.status === 'redo' ? 'bad' : handed ? 'now' : 'todo',
    },
  ]
}

// ── staff ────────────────────────────────────────────────────────────────────

async function StaffTask({ taskId, today, filter }: { taskId: string; today: string; filter: ClassFilter }) {
  const { task, rows, questions, papers } = await getStaffTask(taskRepository, taskId, today)
  const loose = questions.filter((q) => !q.paperId).length
  const paperItems = [
    ...papers.map((p) => ({ id: p.id, name: p.filename, questions: questions.filter((q) => q.paperId === p.id).length, loose: false })),
    ...(loose ? [{ id: LOOSE_QUESTIONS, name: papers.length ? 'Other questions' : 'Questions in this exam', questions: loose, loose: true }] : []),
  ]
  const exam = isExamTask(task)
  // Anything still in one language is translated behind the page.
  const oneLanguage = exam && daysBetween(task.dueOn, today) <= 0 ? questions.filter(needsMalayalam).length : 0
  if (oneLanguage > 0) after(() => translateExamsInBackground(null))
  const hex = ACCENT[task.kind].ring
  const a = ACCENT[task.kind]
  const counts = classCounts(rows.map((r) => r.progress.status))
  const handedIn = rows.filter((r) => isHandedIn(r.progress.status)).length
  // As in the use-cases: once anyone has started, the questions can't change.
  const locked = exam && rows.some((r) => r.progress.status === 'in_progress' || r.progress.status === 'done')
  const percents = rows.flatMap((r) => (r.progress.score && r.progress.score.total > 0 ? [Math.round((r.progress.score.score / r.progress.score.total) * 100)] : []))
  const average = percents.length ? Math.round(percents.reduce((n, p) => n + p, 0) / percents.length) : null
  const next = nextToCheck(
    rows.map((r) => ({ id: r.person.id, status: r.progress.status })),
    null,
  )
  const base = `/tasks/${task.id}`

  const shown = rows
    .filter((r) => matchesFilter(r.progress.status, filter))
    .sort((x, y) => (exam ? pctOf(y.progress) - pctOf(x.progress) : 0))
  const tabs = (exam ? (['all', 'checked', 'not_yet'] as const) : (['all', 'to_check', 'checked', 'redo', 'not_yet'] as const)).map((f) => ({
    href: f === 'all' ? base : `${base}?show=${f}`,
    label: FILTER_LABEL[f](exam),
    count: counts[f],
    active: f === filter,
  }))

  const ranked = exam ? [...rows].filter((r) => r.progress.score).sort((x, y) => pctOf(y.progress) - pctOf(x.progress)).slice(0, 3) : []
  const side = (
    <>
      {isExamSubject(task.kind) && (
        <div className="flex">
          <ManageExamButton subject={task.kind} />
        </div>
      )}
      {next && (
        <Link
          href={`${base}?student=${next.id}`}
          className="group flex items-center gap-3 rounded-2xl p-3.5 transition hover:brightness-110"
          style={{ background: hex, color: onColour(hex) }}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Inbox className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">Check next paper</span>
            <span className="block text-xs opacity-80">
              {counts.to_check} waiting · {rows.find((r) => r.person.id === next.id)?.person.name ?? 'next student'}
            </span>
          </span>
          <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
        </Link>
      )}
      {exam ? (
        <SideBlock title="Scores" right={average !== null ? `avg ${average}%` : undefined}>
          {percents.length ? (
            <>
              <MiniBars hex={hex} values={scoreBands(percents)} labels={['0–19', '20–39', '40–59', '60–79', '80+']} ariaLabel="How the class scored, in bands of 20%" />
              {ranked.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {ranked.map((r, i) => (
                    <li key={r.person.id} className="flex items-center gap-2.5 text-sm">
                      <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold', i === 0 ? 'bg-[#f2b705] text-[color:var(--pc-on-color)]' : i === 1 ? 'bg-[#d9dde6] text-[#1a1f2b]' : 'bg-[#e8c39e] text-[#5a3410]')}>{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{r.person.name ?? r.person.email}</span>
                      <ScorePill pct={pctOf(r.progress)} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-[#606774]">No one has sat it yet.</p>
          )}
        </SideBlock>
      ) : (
        <SideBlock title="Where the class is" right={`${rows.length} students`} className="max-sm:hidden">
          <SplitBar
            parts={[
              { label: 'Checked', value: counts.checked, hex: GREEN },
              { label: 'To check', value: counts.to_check, hex: GOLD },
              { label: 'Redo', value: counts.redo, hex: RED },
              { label: 'Not yet', value: counts.not_yet, hex: GREY },
            ]}
          />
        </SideBlock>
      )}
    </>
  )

  return (
    <div>
      <TaskHero
        task={task}
        back={{ href: `/tasks?week=${task.week.id}`, label: weekLabel(task.week.startsOn) }}
        today={today}
        right={<div className="max-sm:hidden"><RingCard hex={hex} fraction={rows.length ? handedIn / rows.length : 0} center={`${rows.length ? Math.round((handedIn / rows.length) * 100) : 0}%`} title={`${handedIn} of ${rows.length}`} sub={exam ? 'have sat it' : 'handed in'} /></div>}
      />
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <StatTile hex={hex} icon={Users} label={exam ? 'Sat' : 'Handed in'} value={`${handedIn}/${rows.length}`} fraction={rows.length ? handedIn / rows.length : 0} />
          {exam ? (
            <>
              <StatTile hex={hex} icon={ListChecks} label="Questions" value={questions.length} sub={questions.length ? 'ready' : 'add some below'} />
              <StatTile hex={GREEN} icon={Trophy} label="Average" value={average !== null ? `${average}%` : '—'} sub={percents.length ? `top ${Math.max(...percents)}%` : undefined} />
            </>
          ) : (
            <>
              <StatTile hex={GOLD} icon={Inbox} label="To check" value={counts.to_check} sub={counts.to_check ? 'waiting for you' : 'all caught up'} />
              <StatTile hex={GREEN} icon={CheckCircle2} label="Checked" value={counts.checked} sub={counts.redo ? `${counts.redo} sent back` : undefined} />
            </>
          )}
          <StatTile hex={RED} icon={Hourglass} label="Not yet" value={counts.not_yet} sub={daysBetween(task.dueOn, today) > 0 ? 'past the due day' : whenLabel(task, today)} />
        </div>

        <div className={cn('grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]', exam && 'xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_21rem]')}>
          <div className="min-w-0">
        <Window title="Students" hex={hex} right={`${handedIn}/${rows.length}`} bodyClassName="p-0 sm:p-0">
          {rows.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                art={
                  <span className="flex size-12 items-center justify-center rounded-2xl" style={{ background: `${hex}1a`, color: hex }}>
                    <Users className="size-6" aria-hidden />
                  </span>
                }
                title="No students yet"
                sub="Give people a role that can see weekly tasks, and they show up here."
              />
            </div>
          ) : (
            <>
              <div className="border-b border-[#ebeef4] px-4 pt-3 pb-2 sm:px-5">
                <FilterTabs hex={hex} items={tabs} />
              </div>
              {shown.length === 0 ? (
                <p className="p-6 text-center text-sm font-semibold text-[#606774]">No one here.</p>
              ) : (
                <ul className="divide-y divide-[#ebeef4] xl:max-h-[max(16rem,calc(100dvh-var(--bar-h)-var(--view-as-h,0px)-27rem))] xl:overflow-y-auto">
                  {shown.map(({ person, progress }) => {
                    const name = person.name ?? person.email
                    const detail = progress.fileCount ? `${progress.fileCount} ${progress.fileCount === 1 ? 'file' : 'files'}` : progress.score ? `${progress.score.score}/${progress.score.total} marks` : person.name ? person.email : ''
                    const toCheck = bucketOf(progress.status) === 'to_check'
                    const inner = (
                      <>
                        <Avatar name={name} hex={hex} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">{name}</span>
                          {detail && <span className="block truncate text-xs text-muted-foreground">{detail}</span>}
                        </span>
                        {progress.score && <ScorePill pct={pctOf(progress)} />}
                        {toCheck ? (
                          <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold" style={{ background: hex, color: onColour(hex) }}>
                            Check <ArrowRight className="size-3.5" aria-hidden />
                          </span>
                        ) : (
                          <StatusChip status={progress.status} />
                        )}
                      </>
                    )
                    return (
                      <li key={person.id}>
                        {!exam && progress.fileCount > 0 ? (
                          <Link href={`${base}?student=${person.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#f4f8f6] sm:px-5">
                            {inner}
                          </Link>
                        ) : (
                          <div className="flex items-center gap-3 px-4 py-3 sm:px-5">{inner}</div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
          )}
        </Window>
          </div>
          {exam && <div className="min-w-0">
          <Window title="Questions" hex={hex} right={questions.length} bodyClassName="xl:max-h-[max(16rem,calc(100dvh-var(--bar-h)-var(--view-as-h,0px)-27rem))] xl:overflow-y-auto">
            {!locked && daysBetween(task.dueOn, today) <= 0 && (
              <div className="mb-4 space-y-3">
                <QuestionPaperImport endpoint={`/api/tasks/${task.id}/question-paper`} />
                {questions.length === 0 && <p className="text-xs font-semibold text-[#606774]">Opens for students as soon as you save the questions.</p>}
              </div>
            )}
            {!locked && <ExamPapersList taskId={task.id} papers={paperItems} />}
            {oneLanguage > 0 && <p className="mb-3 text-xs font-semibold text-[#606774]">Adding the second language to {oneLanguage} of {questions.length} questions. Refresh in a few minutes.</p>}
            {questions.length > 0 && (
              <ol className="mb-4 divide-y divide-[#ebeef4] overflow-hidden rounded-xl ring-1 ring-[#ebeef4]">
                {questions.map((q, i) => (
                  <li key={q.id} className="flex items-start gap-3 p-3">
                    <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white', a.solid)}>{i + 1}</span>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium">{q.text}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Answer: <span className="font-semibold text-emerald-700">{q.options[q.correctIndex]}</span>
                      </p>
                      {mlOf(q) && (
                        <details className="mt-1 text-xs">
                          <summary className="w-fit cursor-pointer font-semibold text-[#1b3380]">Malayalam</summary>
                          <p lang="ml" className="ml mt-1 font-medium">{mlOf(q)!.text}</p>
                          <p lang="ml" className="ml mt-0.5 text-muted-foreground">{mlOf(q)!.options.join(' · ')}</p>
                        </details>
                      )}
                      {q.mlNote && <p className="mt-1 text-[11px] text-muted-foreground">Check Malayalam: {q.mlNote}</p>}
                    </div>
                    {!locked && (
                      <span className="flex shrink-0">
                        <EditQuestionButton question={{ id: q.id, text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation }} endpoint={`/api/tasks/${task.id}/questions`} />
                        <DeleteQuestionButton taskId={task.id} questionId={q.id} />
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {!locked && daysBetween(task.dueOn, today) > 0 ? (
              <p className="flex items-center gap-2 text-xs font-semibold text-[#606774]">
                <Lock className="size-3.5 shrink-0" aria-hidden /> This exam has closed. To add questions, first move its closing date under Dates & note.
              </p>
            ) : !locked ? (
              <div className="space-y-3">
                <details className="rounded-xl border border-dashed border-border">
                  <summary className="cursor-pointer list-none p-3 text-sm font-semibold text-[#1b3380] [&::-webkit-details-marker]:hidden">+ Add a question by hand</summary>
                  <div className="p-3 pt-0">
                    <QuestionForm taskId={task.id} />
                  </div>
                </details>
              </div>
            ) : (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Lock className="size-3.5" aria-hidden /> Locked: students have started this exam.
              </p>
            )}
          </Window>
          </div>}
          <div className={cn('min-w-0 space-y-4 lg:col-start-2 lg:row-start-1', exam && 'xl:col-start-3')}>
            <div className={cn(card, 'space-y-5 p-5', !next && !exam && 'max-sm:hidden')}>{side}</div>
        <details className={cn(card, 'group overflow-hidden')}>
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${hex}1a`, color: hex }}>
              <CalendarDays className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Dates & note</span>
              <span className="block truncate text-xs font-semibold text-[#606774]">
                {exam && task.opensOn === task.dueOn ? `Closes ${shortDate(task.dueOn)}` : `${shortDate(task.opensOn)} → ${shortDate(task.dueOn)}`}
                {task.note ? ` · ${task.note}` : ' · no note'}
              </span>
            </span>
            <span className="hidden rounded-full bg-[#e9eefa] px-3 py-1 text-xs font-bold text-[#606774] sm:inline group-open:hidden">Edit</span>
            <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
          </summary>
          <div className="border-t border-[#ebeef4] p-4 sm:p-5">
            <TaskSettingsForm taskId={task.id} isExam={exam} initial={task} />
          </div>
        </details>

          </div>
        </div>
      </div>
    </div>
  )
}

const FILTER_LABEL: Record<ClassFilter, (exam: boolean) => string> = {
  all: () => 'All',
  to_check: () => 'To check',
  checked: (exam) => (exam ? 'Sat' : 'Checked'),
  redo: () => 'Redo',
  not_yet: () => 'Not yet',
}

function pctOf(p: TaskProgress): number {
  return p.score && p.score.total > 0 ? Math.round((p.score.score / p.score.total) * 100) : -1
}

async function StaffReview({ taskId, studentId, today }: { taskId: string; studentId: string; today: string }) {
  const [{ task, person, files, progress }, { rows }] = await Promise.all([getSubmissionForReview(taskRepository, taskId, studentId, today), getStaffTask(taskRepository, taskId, today)])
  const name = person.name ?? person.email
  const hex = ACCENT[task.kind].ring
  const base = `/tasks/${task.id}`
  const sent = rows.filter((r) => r.progress.fileCount > 0)
  const at = sent.findIndex((r) => r.person.id === person.id)
  const prev = at > 0 ? sent[at - 1] : null
  const next = nextToCheck(
    rows.map((r) => ({ id: r.person.id, status: r.progress.status })),
    person.id,
  )
  const waiting = rows.filter((r) => bucketOf(r.progress.status) === 'to_check' && r.person.id !== person.id).length
  const pageCount = files.reduce((n, f) => n + f.pageCount, 0)
  const navBtn = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-bold transition'

  return (
    <div>
      <TaskHero task={task} back={{ href: base, label: 'All students' }} today={today} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Window title="Pages" hex={hex} right={pageCount} className="min-w-0">
          {files.length > 0 ? <FilePages files={files} large /> : <EmptyState art={<FileText className="size-8 text-[#999fab]" aria-hidden />} title="Nothing handed in yet" />}
        </Window>

        {/* On a phone the two cards sit around the pages: who it is above, the verdict pinned below. */}
        <div className="contents lg:sticky lg:top-[calc(var(--view-as-h,0px)+var(--bar-h)+0.75rem)] lg:block lg:space-y-4">
          <section className={cn(card, 'order-first space-y-3 p-4 sm:p-5')}>
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={name} hex={hex} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold">{name}</p>
                <p className="text-xs font-semibold text-muted-foreground">
                  {files.length} {files.length === 1 ? 'file' : 'files'} · {pageCount} {pageCount === 1 ? 'page' : 'pages'}
                  {files[0] && ` · sent ${shortDate(dateInIst(files[0].createdAt))}`}
                  {sent.length > 1 && at >= 0 && ` · paper ${at + 1} of ${sent.length}`}
                </p>
              </div>
            </div>
            <StatusChip status={progress.status} />
            <div className="grid grid-cols-2 gap-2">
              {prev ? (
                <Link href={`${base}?student=${prev.person.id}`} className={cn(navBtn, 'bg-[#e9eefa] text-[#1a1f2b] hover:bg-[#e1e7f3]')}>
                  <ArrowLeft className="size-4" aria-hidden /> Previous
                </Link>
              ) : (
                <span className={cn(navBtn, 'bg-[#f1f6f4] text-[#b7bdc7]')}>
                  <ArrowLeft className="size-4" aria-hidden /> Previous
                </span>
              )}
              {next ? (
                <Link href={`${base}?student=${next.id}`} className={cn(navBtn, 'bg-night text-on-night hover:opacity-90')}>
                  Next{waiting ? ` (${waiting})` : ''} <ArrowRight className="size-4" aria-hidden />
                </Link>
              ) : (
                <span className={cn(navBtn, 'bg-emerald-50 text-emerald-700')}>
                  <CheckCircle2 className="size-4" aria-hidden /> All checked
                </span>
              )}
            </div>
            {progress.review?.remark && (
              <p className="rounded-2xl bg-[#f4f8f6] px-4 py-3 text-sm">
                <span className="font-bold">Your last remark: </span>“{progress.review.remark}”
              </p>
            )}
          </section>
          {files.length > 0 && (
            <div className="sticky bottom-3 z-10 rounded-3xl bg-surface p-3 shadow-soft sm:p-4 lg:static">
              <ReviewForm taskId={task.id} appUserId={person.id} current={progress.review} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

