'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Ring } from '@/components/advanced-topics/score'
import { inLanguage, QuestionLanguageToggle, useStudyLanguage } from '@/components/study-language'
import type { MlText } from '@/modules/mentorship/domain/bilingual'
import { durationLabel, percentOf } from '@/modules/advanced-topics/domain/advanced-topics'
import type { TaskExamResult } from '@/modules/tasks/application/use-cases'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const backBtn = 'flex size-10 shrink-0 items-center justify-center rounded-full bg-[#EEF0F8] text-[#1e3a8a] transition hover:opacity-80'
type Status = 'right' | 'wrong' | 'skipped'

const SQUARE: Record<Status, string> = {
  right: 'border-emerald-600 bg-emerald-600 text-white',
  wrong: 'border-red-600 bg-red-600 text-white',
  skipped: 'border-canvas bg-canvas text-fg-2',
}
const WORD: Record<Status, string> = { right: 'Right', wrong: 'Wrong', skipped: 'Not answered' }

/**
 * The mark screen, over the whole page: marks, accuracy and time in big boxes on top; below them every
 * question's number (green right, red wrong) and one question at a time with its right answer.
 */
export function ExamReview({ result, title, onRetry, onClose, reattemptHref, back = { href: '/advanced-topics', label: 'Back to topics' } }: { result: Omit<TaskExamResult, 'review'> & { secondsTaken?: number | null; review: (TaskExamResult['review'][number] & { ml?: MlText })[] }; title: string; /** The director's preview: go again. */ onRetry?: () => void; /** The director's preview: close the marks and stay on the page. */ onClose?: () => void; /** A student may write it again for practice. */ reattemptHref?: string; back?: { href: string; label: string } }) {
  const rows = result.review.map((q, i) => ({ ...q, n: i + 1, status: (q.chosen === null ? 'skipped' : q.chosen === q.correctIndex ? 'right' : 'wrong') as Status }))
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const [at, setAt] = useState(0)
  const shown = filter === 'all' ? rows : rows.filter((r) => r.status === filter)
  const pos = Math.max(0, shown.findIndex((r) => r.n === at + 1))
  const [language] = useStudyLanguage()
  const q = shown[pos] && inLanguage(shown[pos], language)
  const inMl = language === 'ml' && !!q?.ml

  function pick(f: Status | 'all') {
    setFilter(f)
    const first = f === 'all' ? rows[0] : rows.find((r) => r.status === f)
    if (first) setAt(first.n - 1)
  }

  const tabs: { key: Status | 'all'; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: rows.length },
    { key: 'right', label: 'Right', count: result.correct },
    { key: 'wrong', label: 'Wrong', count: result.wrong },
    { key: 'skipped', label: 'Skipped', count: result.unanswered },
  ]

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-canvas text-fg">
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 lg:px-5">
        {onClose ? (
          <button type="button" onClick={onClose} aria-label="Close the preview" className={backBtn}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
        ) : (
          <Link href={back.href} aria-label={back.label} className={backBtn}>
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-base leading-tight font-bold">{title}</p>
          <p className="text-xs font-semibold text-muted-foreground">{onRetry ? 'Preview' : 'Your result'}</p>
        </div>
        <QuestionLanguageToggle hasMl={rows.some((r) => r.ml)} compact />
        {reattemptHref && (
          <Link href={reattemptHref} aria-label="Reattempt" className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[#f2b705] px-3 text-sm font-bold text-[#0a1a3f] sm:px-4">
            <RotateCcw className="size-4" aria-hidden /> <span className="max-sm:hidden">Reattempt</span>
          </Link>
        )}
        {onRetry && (
          <button type="button" onClick={onRetry} aria-label="Try again" className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[#f2b705] px-3 text-sm font-bold text-[#0a1a3f] sm:px-4">
            <RotateCcw className="size-4" aria-hidden /> <span className="max-sm:hidden">Try again</span>
          </button>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2.5 pb-24 lg:gap-4 lg:overflow-hidden lg:px-5 lg:py-4">
        <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-border bg-surface px-3.5 py-2.5 shadow-soft sm:gap-5">
          <Ring pct={percentOf(result.score, result.total)} />
          <dl className="flex min-w-0 flex-1 items-center justify-between gap-2 sm:justify-start sm:gap-10">
            <div className="min-w-0">
              <dt className="text-[11px] font-bold text-muted-foreground">Your marks</dt>
              <dd className="text-2xl leading-tight font-extrabold whitespace-nowrap tabular-nums">
                {result.score}
                <span className="text-sm font-bold text-muted-foreground"> / {result.total}</span>
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold text-muted-foreground">Accuracy</dt>
              <dd className="text-base leading-tight font-extrabold tabular-nums">{percentOf(result.correct, result.correct + result.wrong)}%</dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold text-muted-foreground">Time</dt>
              <dd className="text-base leading-tight font-extrabold whitespace-nowrap tabular-nums">{result.secondsTaken == null ? '–' : durationLabel(result.secondsTaken)}</dd>
            </div>
          </dl>
        </div>

        {!q ? (
          <p className="rounded-3xl bg-surface p-6 text-sm text-muted-foreground shadow-soft">The questions were removed after the exam. Your score stays here.</p>
        ) : (
          <div className="grid gap-2 lg:min-h-0 lg:flex-1 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-4">
            <aside className="flex min-w-0 flex-col gap-2 rounded-3xl bg-surface p-2.5 shadow-soft lg:min-h-0 lg:gap-3 lg:p-4">
              <div className="grid grid-cols-4 gap-1.5">
                {tabs.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => pick(t.key)}
                    disabled={t.count === 0}
                    aria-pressed={filter === t.key}
                    className={cn('rounded-xl border-2 py-1.5 text-center transition disabled:opacity-40', filter === t.key ? 'border-[#1e3a8a] bg-[#1e3a8a] text-white' : 'border-border bg-surface')}
                  >
                    <span className={cn('block text-base leading-tight font-bold tabular-nums', filter !== t.key && t.key === 'right' && 'text-emerald-700', filter !== t.key && t.key === 'wrong' && 'text-red-700')}>{t.count}</span>
                    <span className="block text-[11px] font-semibold">{t.label}</span>
                  </button>
                ))}
              </div>
              <div className="flex gap-2 overflow-x-auto p-1 lg:grid lg:min-h-0 lg:grid-cols-5 lg:content-start lg:overflow-y-auto">
                {shown.map((r) => (
                  <button
                    key={r.n}
                    type="button"
                    onClick={() => setAt(r.n - 1)}
                    aria-label={`Question ${r.n}: ${WORD[r.status]}`}
                    aria-current={q.n === r.n ? 'true' : undefined}
                    className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 text-sm font-semibold tabular-nums lg:w-full', SQUARE[r.status], q.n === r.n && 'ring-2 ring-[#f2b705] ring-offset-1')}
                  >
                    {r.n}
                  </button>
                ))}
              </div>
            </aside>

            <section className="flex min-w-0 flex-col rounded-3xl bg-surface shadow-soft lg:min-h-0 lg:overflow-hidden">
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 lg:px-8">
                <p className="text-base font-extrabold text-[#1e3a8a]">
                  Question {q.n} of {rows.length}
                </p>
                <span className={cn('rounded-full px-3 py-1 text-xs font-bold', q.status === 'right' ? 'bg-emerald-50 text-emerald-900' : q.status === 'wrong' ? 'bg-red-50 text-red-900' : 'bg-canvas text-fg-2')}>{WORD[q.status]}</span>
              </div>
              <div className="px-4 py-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-8">
                <h3 lang={inMl ? 'ml' : 'en'} className={cn('text-base leading-relaxed font-bold whitespace-pre-line lg:text-xl', inMl && 'ml')}>{q.text}</h3>
                <ul className="mt-4 space-y-2.5">
                  {q.options.map((opt, oi) => {
                    const right = oi === q.correctIndex
                    const mine = oi === q.chosen
                    const wrongPick = mine && !right
                    return (
                      <li key={oi} className={cn('flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border-2 px-3 py-2.5 text-base font-semibold', right ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : wrongPick ? 'border-red-600 bg-red-50 text-red-900' : 'border-border')}>
                        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold', right ? 'bg-emerald-600 text-white' : wrongPick ? 'bg-red-600 text-white' : 'bg-canvas text-fg-2')} aria-hidden>
                          {right ? <Check className="size-4" /> : wrongPick ? <X className="size-4" /> : LETTERS[oi]}
                        </span>
                        <span className={cn('min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]', inMl && 'ml')}>{opt}</span>
                        {(right || mine) && (
                          <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold text-white', right ? 'bg-emerald-700' : 'bg-red-700')}>
                            {right && mine ? 'Your answer · Right' : right ? 'Correct answer' : 'Your answer'}
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
                {q.explanation && (
                  <div className="mt-4 rounded-2xl border-l-4 border-[#f2b705] bg-[#f4f6fb] p-3">
                    <p className="text-xs font-extrabold text-[#1e3a8a]">Why</p>
                    <p className="mt-0.5 text-sm font-medium">{q.explanation}</p>
                  </div>
                )}
              </div>
              <div className="flex shrink-0 justify-between gap-2 border-t border-border bg-surface px-3 py-2.5 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:px-8 lg:py-3">
                <button type="button" disabled={pos === 0} onClick={() => setAt(shown[pos - 1].n - 1)} className="inline-flex h-11 w-36 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-border text-sm font-bold disabled:opacity-40">
                  <ChevronLeft className="size-4" aria-hidden /> Previous
                </button>
                <button type="button" disabled={pos >= shown.length - 1} onClick={() => setAt(shown[pos + 1].n - 1)} className="inline-flex h-11 w-36 items-center justify-center gap-1.5 rounded-full bg-[#1e3a8a] text-sm font-bold text-white disabled:opacity-40">
                  Next <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
