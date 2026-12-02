import Link from 'next/link'
import { ArrowLeft, CheckCircle2, ChevronRight, Clock, FileText, Lock, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { ACCENT, KindIcon, Panel, StatusChip, Window, whenLabel } from '@/components/tasks/task-bits'
import { FilePages } from '@/components/tasks/file-pages'
import { TaskUploader } from '@/components/tasks/task-uploader'
import { ExamResult, ExamRunner, StartExam } from '@/components/tasks/task-exam'
import { DeleteQuestionButton, QuestionForm, ReviewForm, TaskSettingsForm } from '@/components/tasks/staff-forms'
import { QuestionPaperImport } from '@/components/exam-papers/question-paper-import'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { getStaffTask, getStudentExam, getStudentTask, getSubmissionForReview } from '@/modules/tasks/application/use-cases'
import type { TaskWithWeek } from '@/modules/tasks/application/ports'
import { TASK_KIND_INFO, TaskNotFoundError, dateInIst, isHandedIn, shortDate, weekLabel, type TaskStatus } from '@/modules/tasks/domain/task'

export default async function TaskPage({ params, searchParams }: { params: Promise<{ taskId: string }>; searchParams: Promise<{ student?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:view')) return <NotInYourRole what="weekly tasks" />
  const { taskId } = await params
  const { student } = await searchParams
  const today = dateInIst(new Date())

  const me = session.user?.id
  const view = sessionCan(session, 'task:manage')
    ? student
      ? StaffReview({ taskId, studentId: student, today })
      : StaffTask({ taskId, today })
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
    <Panel className="mx-auto max-w-md text-center">
      <p className="font-semibold">This task is not available</p>
      <Link href="/tasks" className="mt-3 inline-block text-sm font-semibold text-[#2757b8]">
        Back to tasks
      </Link>
    </Panel>
  )
}

/** The task's coloured header card: big icon, title, week and due day, status, and a few fact chips. */
function TaskHead({ task, back, backLabel, today, status, facts }: { task: TaskWithWeek; back: string; backLabel: string; today: string; status?: TaskStatus; facts: string[] }) {
  const a = ACCENT[task.kind]
  return (
    <>
      <Link href={back} className="mb-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-muted-foreground shadow-[0_0_0_1px_#e6e8f0] hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {backLabel}
      </Link>
      <section className="overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_#e6e8f0,0_10px_28px_-20px_rgba(20,21,59,0.35)]">
        <div className={cn('relative flex items-center gap-3.5 p-4 sm:gap-4 sm:p-6', a.soft)}>
          <span className={cn('pointer-events-none absolute -top-10 -right-8 size-32 rounded-full opacity-15', a.solid)} aria-hidden />
          <KindIcon kind={task.kind} solid className="size-12 rounded-2xl sm:size-14 [&_svg]:size-6 sm:[&_svg]:size-7" />
          <div className="relative min-w-0 flex-1">
            <p className={cn('text-[11px] font-bold tracking-[0.16em] uppercase', a.text)}>Weekly tasks · {weekLabel(task.week.startsOn)}</p>
            <h1 className="mt-0.5 text-[24px] leading-tight font-black tracking-[-0.03em] sm:text-[30px]">{task.title}</h1>
            <p className="text-sm text-[#14153b]/70">{whenLabel(task, today)}</p>
          </div>
          {status && <StatusChip status={status} className="relative hidden sm:inline-flex" />}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-2.5 sm:gap-2 sm:px-6 sm:py-3">
          {status && <StatusChip status={status} className="sm:hidden" />}
          {facts.map((f) => (
            <span key={f} className="rounded-full bg-[#EEF0F8] px-2.5 py-1 text-xs font-bold text-[#14153b]/80">
              {f}
            </span>
          ))}
        </div>
      </section>
      <AgentNotes place="task" id={task.id} label={`${task.title} · ${weekLabel(task.week.startsOn)}`} kindLabel="Task" permission="task:view" />
    </>
  )
}

function factsFor(task: TaskWithWeek): string[] {
  if (TASK_KIND_INFO[task.kind].mode === 'exam') return [`${task.durationMinutes ?? 30} minutes`, 'One attempt', 'Multiple choice']
  return [task.target ? `${task.target} questions + answers` : 'Any number of questions', 'Handwritten', 'Photo or PDF']
}

// ── student ──────────────────────────────────────────────────────────────────

async function StudentTask({ taskId, me, today }: { taskId: string; me: string; today: string }) {
  const { task, progress, files } = await getStudentTask(taskRepository, taskId, me, today)
  const back = `/tasks?week=${task.week.id}`
  const head = <TaskHead task={task} back={back} backLabel="Tasks" today={today} status={progress.status} facts={factsFor(task)} />

  if (TASK_KIND_INFO[task.kind].mode === 'exam') {
    const exam = await getStudentExam(taskRepository, taskId, me, new Date())
    return (
      <div className={cn('mx-auto space-y-4', exam.state === 'running' ? 'max-w-5xl' : 'max-w-2xl')}>
        {head}
        {task.note && exam.state !== 'running' && (
          <Window title="Portions covered">
            <p className="text-sm whitespace-pre-line">{task.note}</p>
          </Window>
        )}
        {exam.state === 'done' && <ExamResult result={exam.result} />}
        {exam.state === 'running' && <ExamRunner taskId={task.id} title={task.title} questions={exam.questions} secondsLeft={exam.secondsLeft} />}
        {exam.state === 'ready' && (
          <Window title="Ready when you are">
            <StartExam taskId={task.id} questionCount={exam.questionCount} minutes={task.durationMinutes ?? 30} />
          </Window>
        )}
        {(exam.state === 'upcoming' || exam.state === 'missed' || exam.state === 'not_ready') && (
          <Window title="Exam">
            <div className="flex flex-col items-center py-4 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">{exam.state === 'missed' ? <Lock className="size-6" aria-hidden /> : <Clock className="size-6" aria-hidden />}</span>
              <p className="mt-3 font-semibold">{exam.state === 'upcoming' ? `Opens on ${shortDate(task.opensOn)}` : exam.state === 'missed' ? 'This exam has closed' : 'Questions coming soon'}</p>
            </div>
          </Window>
        )}
      </div>
    )
  }

  const locked = progress.review?.status === 'checked'
  const opened = progress.status !== 'upcoming'
  const pages = files.reduce((n, f) => n + f.pageCount, 0)
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {head}

      {progress.review && (
        <div className={cn('flex gap-3 rounded-2xl border p-4', progress.review.status === 'redo' ? 'border-red-200 bg-red-50' : 'border-emerald-200 bg-emerald-50')}>
          {progress.review.status === 'redo' ? <RotateCcw className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden /> : <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />}
          <div>
            <p className="text-sm font-semibold">{progress.review.status === 'redo' ? 'Redo asked by your teacher' : 'Checked by your teacher'}</p>
            {progress.review.remark && <p className="mt-0.5 text-sm">{progress.review.remark}</p>}
          </div>
        </div>
      )}

      {task.note && (
        <Window title="From your teacher">
          <p className="text-sm whitespace-pre-line">{task.note}</p>
        </Window>
      )}

      <Window title="Your pages" right={pages ? `${pages} ${pages === 1 ? 'page' : 'pages'}` : undefined}>
        {files.length > 0 ? (
          <FilePages files={files} removable={!locked} />
        ) : (
          <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-border py-8 text-center">
            <span className={cn('flex size-12 items-center justify-center rounded-2xl', ACCENT[task.kind].soft, ACCENT[task.kind].text)}>
              <FileText className="size-6" aria-hidden />
            </span>
            <p className="mt-3 text-sm font-semibold">{opened ? 'Nothing uploaded yet' : `Opens ${shortDate(task.opensOn)}`}</p>
          </div>
        )}
        {opened && !locked && (
          <div className="mt-4">
            <TaskUploader taskId={task.id} label={files.length ? 'Add more pages' : 'Upload pages'} />
          </div>
        )}
      </Window>
    </div>
  )
}

// ── staff ────────────────────────────────────────────────────────────────────

async function StaffTask({ taskId, today }: { taskId: string; today: string }) {
  const { task, rows, questions } = await getStaffTask(taskRepository, taskId, today)
  const isExam = TASK_KIND_INFO[task.kind].mode === 'exam'
  const handedIn = rows.filter((r) => isHandedIn(r.progress.status)).length
  const toCheck = rows.filter((r) => r.progress.status === 'submitted' || r.progress.status === 'late').length
  const a = ACCENT[task.kind]
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <TaskHead task={task} back={`/tasks?week=${task.week.id}`} backLabel={weekLabel(task.week.startsOn)} today={today} facts={factsFor(task)} />

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { k: isExam ? 'Sat' : 'Handed in', v: `${handedIn}/${rows.length}` },
          { k: isExam ? 'Questions' : 'To check', v: String(isExam ? questions.length : toCheck) },
          { k: 'Not yet', v: String(rows.length - handedIn) },
        ].map((s) => (
          <div key={s.k} className={cn('rounded-2xl p-3 sm:p-4', a.soft)}>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase">{s.k}</p>
            <p className="text-xl font-bold sm:text-2xl">{s.v}</p>
          </div>
        ))}
      </div>

      <details className="group overflow-hidden rounded-2xl border border-border bg-white">
        <summary className="flex cursor-pointer list-none items-center gap-3 bg-[#faf7ee] px-4 py-2.5 text-sm font-semibold sm:px-5 [&::-webkit-details-marker]:hidden">
          <span className="flex gap-1" aria-hidden>
            <span className="size-2 rounded-full bg-[#14153b]/15" />
            <span className="size-2 rounded-full bg-[#14153b]/15" />
            <span className="size-2 rounded-full bg-[#14153b]/15" />
          </span>
          <span className="flex-1">Dates & note</span>
          <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
        </summary>
        <div className="border-t border-border p-4 sm:p-5">
          <TaskSettingsForm taskId={task.id} isExam={isExam} initial={task} />
        </div>
      </details>

      {isExam && (
        <Window title="Questions" right={questions.length}>
          {questions.length > 0 && (
            <ol className="mb-4 divide-y divide-border overflow-hidden rounded-xl border border-border">
              {questions.map((q, i) => (
                <li key={q.id} className="flex items-start gap-3 p-3">
                  <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white', a.solid)}>{i + 1}</span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{q.text}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Answer: <span className="font-semibold text-emerald-700">{q.options[q.correctIndex]}</span>
                    </p>
                  </div>
                  {handedIn === 0 && <DeleteQuestionButton taskId={task.id} questionId={q.id} />}
                </li>
              ))}
            </ol>
          )}
          {handedIn === 0 ? (
            <div className="space-y-3">
              <QuestionPaperImport endpoint={`/api/tasks/${task.id}/question-paper`} />
              <details className="rounded-xl border border-dashed border-border">
                <summary className="cursor-pointer list-none p-3 text-sm font-semibold text-[#2757b8] [&::-webkit-details-marker]:hidden">+ Add a question by hand</summary>
                <div className="p-3 pt-0">
                  <QuestionForm taskId={task.id} />
                </div>
              </details>
            </div>
          ) : (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Lock className="size-3.5" aria-hidden /> Locked: students have sat this exam.
            </p>
          )}
        </Window>
      )}

      <Window title="Students" right={`${handedIn}/${rows.length}`} bodyClassName="p-0 sm:p-0">
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground sm:px-5">No students yet. Give people a role that can see weekly tasks.</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map(({ person, progress }) => {
              const name = person.name ?? person.email
              const detail = progress.score ? `${progress.score.score}/${progress.score.total} marks` : progress.fileCount ? `${progress.fileCount} ${progress.fileCount === 1 ? 'file' : 'files'}` : ''
              const inner = (
                <>
                  <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold', a.soft, a.text)} aria-hidden>
                    {name[0]?.toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{name}</span>
                    {detail && <span className="block text-xs text-muted-foreground">{detail}</span>}
                  </span>
                  <StatusChip status={progress.status} />
                </>
              )
              return (
                <li key={person.id}>
                  {!isExam && progress.fileCount > 0 ? (
                    <Link href={`/tasks/${task.id}?student=${person.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40 sm:px-5">
                      {inner}
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
                      {inner}
                      {!isExam && <span className="size-4 shrink-0" aria-hidden />}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Window>
    </div>
  )
}

async function StaffReview({ taskId, studentId, today }: { taskId: string; studentId: string; today: string }) {
  const { task, person, files, progress } = await getSubmissionForReview(taskRepository, taskId, studentId, today)
  const name = person.name ?? person.email
  const a = ACCENT[task.kind]
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <TaskHead task={task} back={`/tasks/${task.id}`} backLabel="All students" today={today} facts={factsFor(task)} />
      <Panel className="flex items-center gap-3">
        <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full font-bold text-white', a.solid)} aria-hidden>
          {name[0]?.toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{name}</p>
          <p className="text-xs text-muted-foreground">
            {files.length} {files.length === 1 ? 'file' : 'files'}
            {files[0] && ` · sent ${shortDate(dateInIst(files[0].createdAt))}`}
          </p>
        </div>
        <StatusChip status={progress.status} />
      </Panel>
      <Window title="Pages" right={files.reduce((n, f) => n + f.pageCount, 0)}>
        {files.length > 0 ? <FilePages files={files} large /> : <p className="text-sm text-muted-foreground">Nothing handed in yet.</p>}
      </Window>
      {files.length > 0 && (
        <div className="sticky bottom-3 z-10 rounded-2xl border border-border bg-white p-3 shadow-xl sm:p-4">
          <ReviewForm taskId={task.id} appUserId={person.id} current={progress.review} />
        </div>
      )}
    </div>
  )
}
