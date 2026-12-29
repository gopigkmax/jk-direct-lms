import Link from 'next/link'
import { btnDark, btnMain, btnSoft } from '@/components/porcelain/ui'
import { monthLabel, type ExamSubject } from '@/modules/tasks/domain/monthly-exam'
import { shortDate } from '@/modules/tasks/domain/task'
import type { MonthlyCard } from '@/modules/tasks/application/monthly-exam'
import type { MonthlyExamSummary } from '@/modules/tasks/application/ports'
import { cn } from '@/lib/utils'

const size = 'min-h-10 min-w-0 flex-1 px-3 text-[13px]'
const strip = 'rounded-xl bg-canvas px-3 py-2 text-xs font-semibold'
const monthName = (month: string) => monthLabel(month).split(' ')[0]

/** Can it be sat right now? */
export const canSit = ({ exam, status }: MonthlyCard) => status === 'in_progress' || (status === 'open' && exam.questions > 0)

function line({ exam, status, score }: MonthlyCard): string {
  if (score) return `scored ${score.score} of ${score.total}`
  if (status === 'missed') return `closed on ${shortDate(exam.closesOn)}`
  if (status === 'upcoming') return `opens ${shortDate(exam.opensOn)}`
  return `${exam.questions} marks · till ${shortDate(exam.closesOn)}`
}

/** One line about the month's exam, on its subject's card on Tasks. */
export function ExamLine({ card }: { card?: MonthlyCard }) {
  return (
    <p className={strip}>
      {card ? (
        <>
          <b className="font-extrabold">{monthName(card.exam.month)} exam</b> · {line(card)}
          {card.exam.materials > 0 && (
            <Link href={`/tasks/monthly/${card.exam.id}?notes=1`} className="ml-1.5 font-bold underline">
              Notes
            </Link>
          )}
        </>
      ) : (
        'No monthly exam yet'
      )}
    </p>
  )
}

/** The student's way into the month's exam: take it, go on with it, or see the marks. */
export function TakeExamButton({ card }: { card?: MonthlyCard }) {
  if (!card) return <span className={cn(btnSoft, size, 'bg-canvas text-fg-2 hover:opacity-100')}>Take exam</span>
  const href = `/tasks/monthly/${card.exam.id}`
  if (canSit(card)) {
    return (
      <Link href={href} className={cn(btnMain, size)}>
        {card.status === 'in_progress' ? 'Continue exam' : 'Take exam'}
      </Link>
    )
  }
  return (
    <Link href={href} className={cn(btnSoft, size, 'bg-canvas')}>
      {card.status === 'done' ? 'See marks' : 'Exam details'}
    </Link>
  )
}

/** The same line for staff: how ready this month's exam is. */
export function StaffExamLine({ exam, month }: { exam?: MonthlyExamSummary; month: string }) {
  return (
    <p className={strip}>
      <b className="font-extrabold">{monthName(month)} exam</b> · {!exam?.questions ? 'no questions yet' : `${exam.questions} questions · ${exam.published ? `open · ${exam.attempts} sat` : 'not open yet'}`}
    </p>
  )
}

export function ManageExamButton({ subject }: { subject: ExamSubject }) {
  return (
    <Link href={`/tasks/monthly/manage/${subject}`} className={cn(btnDark, size)}>
      Manage exam
    </Link>
  )
}
