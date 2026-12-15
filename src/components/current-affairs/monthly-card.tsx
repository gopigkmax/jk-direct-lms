import Link from 'next/link'
import { ArrowRight, Newspaper } from 'lucide-react'
import { monthLabel, type MonthlyStatus } from '@/modules/tasks/domain/monthly-exam'
import { shortDate } from '@/modules/tasks/domain/task'
import type { MonthlyCard } from '@/modules/tasks/application/monthly-exam'
import { cn } from '@/lib/utils'

const ACTION: Record<MonthlyStatus, string> = { upcoming: 'Read notes', open: 'Take exam', in_progress: 'Continue', done: 'See answers', missed: 'Read notes' }

function line(card: MonthlyCard): string {
  const { exam, status, score } = card
  if (status === 'done' && score) return `Scored ${score.score} of ${score.total}`
  if (status === 'missed') return 'This exam has closed'
  if (status === 'upcoming') return `Exam on ${shortDate(exam.opensOn)}`
  if (status === 'open' && exam.questions === 0) return 'Questions coming soon'
  return exam.opensOn === exam.closesOn ? `Open today · ${exam.durationMinutes} minutes` : `Open till ${shortDate(exam.closesOn)} · ${exam.durationMinutes} minutes`
}

/** The month's current affairs exam on the Tasks pages, with its own button. */
export function MonthlyExamCard({ card }: { card: MonthlyCard }) {
  const { exam, status } = card
  const canSit = (status === 'open' && exam.questions > 0) || status === 'in_progress'
  return (
    <section className="flex items-center gap-3 rounded-[1.75rem] bg-surface p-4 shadow-soft max-sm:rounded-[1.25rem] max-sm:gap-2.5 max-sm:p-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#e6ebf8] text-[#1b3380] max-sm:size-9 max-sm:rounded-xl">
        <Newspaper className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] leading-snug font-extrabold max-sm:text-[13px]">
          Current affairs exam<span className="max-sm:hidden"> · {monthLabel(exam.month)}</span>
        </h2>
        <p className="text-xs font-semibold text-fg-2">{line(card)}</p>
      </div>
      <Link
        href={`/tasks/monthly/${exam.id}`}
        className={cn(
          'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold max-sm:h-9 max-sm:px-3 max-sm:text-xs',
          canSit ? 'bg-[#f2b705] text-[color:var(--pc-on-color)] hover:brightness-105' : 'bg-[#e9eefa] text-[#1a1f2b] hover:bg-[#e1e7f3]',
        )}
      >
        {canSit || status === 'done' ? ACTION[status] : 'Read notes'} <ArrowRight className="size-4 max-sm:hidden" aria-hidden />
      </Link>
    </section>
  )
}
