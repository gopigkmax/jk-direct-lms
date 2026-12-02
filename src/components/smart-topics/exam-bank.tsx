import Link from 'next/link'
import { ChevronRight, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { examQuestionTarget, examSlots } from '@/modules/mentorship/domain/schedule'

interface BankExam {
  id: string
  dayNumber: number
  questionCount: number
}

/**
 * The director's question bank as a plain list: each exam with how many questions it has against what it
 * should have. Grouped in the programme's 25-day phases. Tap a row to add or review its questions.
 */
export function ExamBank({ programmeId, exams }: { programmeId: string; exams: BankExam[] }) {
  const byDay = new Map(exams.map((e) => [e.dayNumber, e]))
  const slots = examSlots()
  const totalTarget = slots.reduce((n, s) => n + examQuestionTarget(s.kind), 0)
  const total = slots.reduce((n, s) => n + Math.min(byDay.get(s.dayNumber)?.questionCount ?? 0, examQuestionTarget(s.kind)), 0)
  const readyExams = slots.filter((s) => (byDay.get(s.dayNumber)?.questionCount ?? 0) >= examQuestionTarget(s.kind)).length
  const phases = [1, 26, 51, 76].map((from) => ({ from, to: Math.min(90, from + 24), slots: slots.filter((s) => s.dayNumber >= from && s.dayNumber <= from + 24) }))

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight">
          Exam <span className="serif-i">questions</span>
        </h2>
        <p className="text-sm text-muted-foreground">
          <span className="font-bold text-foreground">{readyExams}</span> of {slots.length} exams ready · {total}/{totalTarget} questions
        </p>
      </div>

      <div className="space-y-6">
        {phases.map((ph) => (
          <div key={ph.from}>
            <h3 className="mb-2 text-sm font-bold tracking-tight">
              Days {ph.from}–{ph.to}
            </h3>
            <ul className="sticker-flat divide-y divide-border px-2">
              {ph.slots.map((s) => {
                const e = byDay.get(s.dayNumber)
                if (!e) return null
                const target = examQuestionTarget(s.kind)
                const ready = e.questionCount >= target
                return (
                  <li key={s.dayNumber}>
                    <Link href={`/smart-topics/${programmeId}/exam/${e.id}?from=configure`} className="flex items-center gap-4 rounded-xl px-2 py-3.5 transition-colors hover:bg-muted/60">
                      {s.kind !== 'window' && <Trophy className="size-4 shrink-0 text-[#2757b8]" aria-hidden />}
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{s.title}</span>
                      <span className="hidden h-2 w-24 overflow-hidden rounded-full bg-[#14153b]/10 sm:block" aria-hidden>
                        <span className={cn('block h-full rounded-full', ready ? 'bg-[#2757b8]' : 'bg-[#14153b]')} style={{ width: `${Math.min(100, (e.questionCount / target) * 100)}%` }} />
                      </span>
                      <span className={cn('st-num w-14 shrink-0 text-right text-sm font-bold', e.questionCount === 0 && 'text-red-600')}>
                        {e.questionCount}
                        <span className="font-medium text-muted-foreground"> / {target}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
