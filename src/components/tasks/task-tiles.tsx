import Link from 'next/link'
import { cn } from '@/lib/utils'
import { PaperTile } from '@/components/porcelain/paper-tile'
import { AreaChart, Banner, CardTitle, Donut, PC, Sym, btnDark, btnGhost, btnMain, btnSoft, card, tint } from '@/components/porcelain/ui'
import { SHORT, whenLabel } from './task-bits'
import { TaskUploader } from './task-uploader'
import { ExamLine, ManageExamButton, StaffExamLine, TakeExamButton } from '@/components/monthly-exams/monthly-card'
import type { MonthlyCard } from '@/modules/tasks/application/monthly-exam'
import type { MonthlyExamSummary } from '@/modules/tasks/application/ports'
import { isExamSubject } from '@/modules/tasks/domain/monthly-exam'
import type { StaffTaskSummary, TaskProgress } from '@/modules/tasks/application/use-cases'
import { STATUS_LABEL, shortDate, type WeeklyTaskEntity } from '@/modules/tasks/domain/task'

/*
 * The week on the Tasks page, in the Porcelain look: the weekly exam leads on the green banner (it is
 * what shows a student's progress), with the week in a ring and the weeks in a chart beside it, and the
 * three papers below, each with its upload and its monthly exam. The same pieces serve the class, one student seen by staff, and a student.
 */

/** Exam banner + ring + chart on one row, the papers under it. */
export function WeekBoard({ exam, ring, chart, papers }: { exam: React.ReactNode; ring: React.ReactNode; chart: React.ReactNode; papers: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 xl:gap-4">
      {/* On a phone the papers sit right under the exam, and the ring follows them. */}
      <div className={cn('grid gap-3 max-sm:contents sm:grid-cols-2 xl:min-h-[15.5rem] xl:gap-4', exam ? 'xl:grid-cols-[minmax(0,1fr)_17rem_21rem]' : 'xl:grid-cols-[19rem_minmax(0,1fr)]')}>
        {exam && <div className="grid min-h-0 sm:col-span-2 xl:col-span-1">{exam}</div>}
        {ring && <div className="grid min-h-0 max-sm:order-2 max-sm:[&:not(:has(>:not(.max-sm\:hidden)))]:hidden">{ring}</div>}
        {chart}
      </div>
      <div className="grid gap-3 max-sm:order-1 max-sm:gap-2.5 lg:grid-cols-3 xl:gap-4">{papers}</div>
    </div>
  )
}

export function RingCard({ title, value, total, caption, facts }: { title: string; value: number; total: number; caption: string; facts: { label: string; value: React.ReactNode; color: string }[] }) {
  return (
    <section className={cn(card, 'flex flex-col gap-3 p-4 max-sm:gap-2 max-sm:p-3 sm:p-5')}>
      <CardTitle icon={<Sym name="task_alt" />} color={PC.em} title={title} />
      <div className="flex flex-1 items-center gap-3">
        <Donut pct={total ? (value / total) * 100 : 0} color={PC.em} className="w-28 shrink-0 max-sm:w-20">
          <span className="block text-2xl font-extrabold tabular-nums max-sm:text-lg">{total ? Math.round((value / total) * 100) : 0}%</span>
          <span className="block text-[10px] font-semibold text-fg-2">{caption}</span>
        </Donut>
        <dl className="grid min-w-0 flex-1 gap-1.5">
          {facts.map((f) => (
            <div key={f.label} className="flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 max-sm:py-1" style={{ background: tint(f.color, 12) }}>
              <dt className="truncate text-xs font-semibold">{f.label}</dt>
              <dd className="text-base font-extrabold tabular-nums">{f.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

export function ChartCard({ title, big, caption, values, labels, empty }: { title: string; big: string; caption: string; values: number[]; labels: string[]; empty: string }) {
  return (
    <section className={cn(card, 'flex min-h-48 flex-col gap-2 p-4 max-sm:hidden sm:p-5 xl:min-h-0')}>
      <CardTitle icon={<Sym name="trending_up" />} color={PC.em} title={title} />
      <p className="flex items-end gap-2">
        <span className="text-2xl leading-none font-extrabold tabular-nums">{big}</span>
        <span className="text-xs font-semibold text-fg-2">{caption}</span>
      </p>
      {values.length > 1 ? (
        <>
          <AreaChart values={values} color={PC.em} label={`${title}: ${labels.map((l, i) => `${l} ${values[i]}%`).join(', ')}`} className="min-h-14 flex-1 max-sm:min-h-0" />
          <p className="flex justify-between text-[11px] font-semibold text-fg-2">
            <span>{labels[0]}</span>
            <span>{labels.at(-1)}</span>
          </p>
        </>
      ) : (
        <p className="flex flex-1 items-center justify-center text-center text-xs font-semibold text-fg-2">{empty}</p>
      )}
    </section>
  )
}

const locked = 'inline-flex min-h-10 items-center gap-2 rounded-full bg-white/15 px-5 text-sm font-bold text-white'

/** The weekly exam for the class: how many sat it, and the way to set it up. */
export function ClassExam({ s, today }: { s: StaffTaskSummary; today: string }) {
  return (
    <Banner
      eyebrow={`Weekly exam · ${whenLabel(s.task, today)}`}
      title={s.task.title}
      sub={s.task.note ? `Portions: ${s.task.note}` : undefined}
      facts={[
        { icon: <Sym name="quiz" />, text: s.questionCount ? `${s.questionCount} questions` : 'No questions yet' },
        { icon: <Sym name="groups" />, text: `${s.handedIn} of ${s.students} sat` },
        ...(s.averagePercent !== null ? [{ icon: <Sym name="military_tech" />, text: `Average ${s.averagePercent}%` }] : []),
      ]}
      actions={
        <Link href={`/tasks/${s.task.id}`} className={btnMain}>
          Manage exam <Sym name="arrow_forward" className="text-[18px]" />
        </Link>
      }
    />
  )
}

/** One person's weekly exam: their own, or (with `viewing`) a student's as staff see it. */
export function PersonExam({ task, progress, today, viewing }: { task: WeeklyTaskEntity; progress: TaskProgress; today: string; viewing?: string }) {
  const s = progress.status
  const href = viewing ? `/tasks/${task.id}?student=${viewing}` : `/tasks/${task.id}`
  const score = progress.score
  const can = !viewing && (s === 'open' || s === 'due_today' || s === 'in_progress')
  return (
    <Banner
      eyebrow={`Weekly exam · ${whenLabel(task, today)} · ${STATUS_LABEL[s]}`}
      title={task.title}
      sub={task.note ? `Portions: ${task.note}` : undefined}
      facts={[
        score ? { icon: <Sym name="military_tech" />, text: `${score.score} of ${score.total} marks` } : { icon: <Sym name="event" />, text: `${task.durationMinutes ?? 30} minutes, one attempt` },
      ]}
      actions={
        score ? (
          <Link href={href} className={btnMain}>
            See answers <Sym name="arrow_forward" className="text-[18px]" />
          </Link>
        ) : can ? (
          <Link href={href} className={btnMain}>
            {s === 'in_progress' ? 'Continue exam' : 'Start exam'} <Sym name="arrow_forward" className="text-[18px]" />
          </Link>
        ) : (
          <>
            <span className={locked}>
              <Sym name="lock" className="text-[18px]" /> {s === 'missed' || s === 'no_questions' ? STATUS_LABEL[s] : whenLabel(task, today)}
            </span>
            <Link href={href} className={btnGhost}>
              Details
            </Link>
          </>
        )
      }
    />
  )
}

/** A paper for the class: how many handed it in, the way to check them, and the month's exam to set up. */
export function ClassPaper({ s, today, exam }: { s: StaffTaskSummary; today: string; /** This month's exam on it, once it exists. */ exam?: MonthlyExamSummary }) {
  const subject = isExamSubject(s.task.kind) ? s.task.kind : null
  return (
    <PaperTile
      kind={s.task.kind}
      href={`/tasks/${s.task.id}`}
      title={s.task.title}
      due={whenLabel(s.task, today)}
      figure={`${s.handedIn}`}
      caption={`of ${s.students} handed in`}
      pct={s.students ? (s.handedIn / s.students) * 100 : 0}
      badge={s.toCheck > 0 ? `${s.toCheck} to check` : undefined}
      action="Check papers"
      note={subject ? <StaffExamLine exam={exam} month={today.slice(0, 7)} /> : undefined}
      actions={
        subject ? (
          <>
            <Link href={`/tasks/${s.task.id}`} className={cn(btnSoft, 'min-h-10 min-w-0 flex-1 bg-canvas px-3 text-[13px]')}>
              Check papers
            </Link>
            <ManageExamButton subject={subject} />
          </>
        ) : undefined
      }
    />
  )
}

/** One person's paper: upload it (or look at what was sent), and the month's exam on it. */
export function PersonPaper({ task, progress, today, viewing, exam }: { /** The monthly exam on this subject, if one is open to students. */ exam?: MonthlyCard; task: WeeklyTaskEntity; progress: TaskProgress; today: string; viewing?: string }) {
  const s = progress.status
  const href = viewing ? `/tasks/${task.id}?student=${viewing}` : `/tasks/${task.id}`
  const files = progress.fileCount
  const uploadable = !viewing && s !== 'upcoming' && s !== 'done'
  const view = (label: string) => (
    <Link href={href} className={cn(btnDark, 'min-w-0 flex-1 px-3 text-[13px]')}>
      {label}
    </Link>
  )
  return (
    <PaperTile
      kind={task.kind}
      href={href}
      title={task.title}
      due={
        <>
          <span className="max-sm:hidden">{SHORT[task.kind]} · </span>
          {whenLabel(task, today)}
        </>
      }
      figure={`${files}`}
      caption={
        <>
          <span className="max-sm:hidden">{files === 1 ? 'file' : 'files'} </span>sent
          {uploadable && files > 0 && (
            <Link href={href} className="ml-1.5 font-bold text-fg underline">
              View
            </Link>
          )}
        </>
      }
      pct={s === 'done' ? 100 : files ? 60 : 0}
      badge={STATUS_LABEL[s]}
      action=""
      note={
        <>
          {progress.review?.remark && <p className={cn('rounded-xl px-3 py-1.5 text-xs font-medium', progress.review.status === 'redo' ? 'bg-blush' : 'bg-canvas')}>{progress.review.remark}</p>}
          <ExamLine card={exam} />
        </>
      }
      actions={
        <>
        {uploadable ? (
          <div className="flex min-w-0 flex-1 [&>div]:flex-1">
            <TaskUploader taskId={task.id} label={files ? 'Add pages' : 'Upload'} buttonClassName={cn(btnDark, 'w-full px-3 text-[13px]')} />
          </div>
        ) : files > 0 ? (
          view(viewing ? 'Review' : 'View')
        ) : (
          <span className="flex min-h-10 flex-1 items-center justify-center rounded-full bg-canvas px-4 text-[13px] font-bold text-fg-2">
            {s === 'done' ? 'Checked' : s === 'upcoming' ? `Opens ${shortDate(task.opensOn)}` : s === 'missed' ? 'Missed' : 'Nothing sent yet'}
          </span>
        )}
        {!viewing && <TakeExamButton card={exam} />}
        </>
      }
    />
  )
}
