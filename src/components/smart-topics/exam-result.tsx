'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ExamResult } from '@/modules/mentorship/application/use-cases'
import { percent } from '@/modules/mentorship/application/use-cases'
import { inLanguage, QuestionLanguageToggle, useStudyLanguage } from '@/components/study-language'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/** The score, then the mistakes: what you chose, what was right, and why. */
export function ExamResultView({ result }: { result: ExamResult }) {
  const [filter, setFilter] = useState<'mistakes' | 'all'>('mistakes')
  const rows = result.review.map((q, i) => ({ ...q, n: i + 1, right: q.chosen === q.correctIndex }))
  const mistakes = rows.filter((r) => !r.right)
  const shown = filter === 'mistakes' ? mistakes : rows
  const pct = percent(result.score, result.total)
  const [language] = useStudyLanguage()

  const tone = pct >= 75 ? { ring: '#10b981', label: pct === 100 ? 'Perfect paper' : 'Excellent work' } : pct >= 40 ? { ring: '#f2b705', label: 'Good effort, keep going' } : { ring: '#f0507b', label: 'Revise and try the next one' }
  const R = 52
  const C = 2 * Math.PI * R
  const marks = Number.isInteger(result.score) ? String(result.score) : result.score.toFixed(2).replace(/\.?0+$/, '')

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-[1.75rem] bg-night text-on-night shadow-soft">
        <div className="px-5 pt-5 pb-1 text-center sm:px-7">
          <p className="truncate text-xs font-semibold opacity-70">{result.slot.title}</p>
        </div>
        <div className="flex flex-col items-center gap-5 px-5 pt-3 pb-6 sm:flex-row sm:justify-center sm:gap-8 sm:px-7">
          <div className="relative size-36 shrink-0" role="img" aria-label={`${pct} percent`}>
            <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
              <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="10" />
              <circle cx="60" cy="60" r={R} fill="none" stroke={tone.ring} strokeWidth="10" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(100, Math.max(0, pct)) / 100)} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-4xl font-bold tracking-tight tabular-nums">
              {pct}
              <span className="text-lg opacity-70">%</span>
            </span>
          </div>
          <div className="text-center sm:text-left">
            <p className="text-xs font-semibold opacity-70">Your marks</p>
            <p className="mt-0.5 text-5xl leading-none font-bold tracking-tight tabular-nums">
              {marks}
              <span className="text-2xl font-semibold opacity-60"> / {result.total}</span>
            </p>
            <p className="mt-2 text-sm font-semibold" style={{ color: tone.ring }}>
              {tone.label}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-px bg-white/10 text-center">
          {[
            { k: 'Right', v: result.correct, c: '#34d399' },
            { k: 'Wrong', v: result.wrong, c: '#fb7185' },
            { k: 'Skipped', v: result.unanswered, c: '#cbd5e1' },
          ].map((x) => (
            <div key={x.k} className="bg-night px-2 py-3.5">
              <dd className="text-2xl leading-none font-bold tabular-nums" style={{ color: x.c }}>
                {x.v}
              </dd>
              <dt className="mt-1 text-xs font-semibold opacity-75">{x.k}</dt>
            </div>
          ))}
        </dl>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex rounded-full border-[1.5px] border-[#14153b] p-0.5 text-sm font-semibold" role="group" aria-label="Show">
          {(['mistakes', 'all'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={cn('h-9 rounded-full px-4', filter === f ? 'bg-night text-on-night' : 'text-[#14153b]')}
            >
              {f === 'mistakes' ? `Mistakes (${mistakes.length})` : `All (${rows.length})`}
            </button>
          ))}
        </div>
        <QuestionLanguageToggle hasMl={rows.some((r) => r.ml)} />
      </div>

      {shown.length === 0 && (
        <p className="sticker-flat p-6 text-center text-sm text-muted-foreground">No mistakes. A perfect paper. 🎯</p>
      )}

      <ol className="space-y-4">
        {shown.map((row) => inLanguage(row, language)).map((q) => (
          <li key={q.n} lang={language === 'ml' && q.ml ? 'ml' : 'en'} className={cn('sticker-flat p-4 sm:p-5', language === 'ml' && q.ml && 'ml')}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#2757b8]">Question {q.n}</span>
              <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-bold', q.right ? 'bg-emerald-100 text-emerald-800' : q.chosen === null ? 'bg-slate-100 text-slate-700' : 'bg-red-100 text-red-800')}>
                {q.right ? 'Correct' : q.chosen === null ? 'Skipped' : 'Wrong'}
              </span>
            </div>
            <p className="font-semibold leading-snug">{q.text}</p>
            <ul className="mt-3 space-y-2">
              {q.options.map((opt, oi) => {
                const isRight = oi === q.correctIndex
                const isWrongPick = oi === q.chosen && !isRight
                return (
                  <li
                    key={oi}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border-2 px-3 py-2 text-sm',
                      isRight && 'border-emerald-600 bg-emerald-50 text-emerald-950',
                      isWrongPick && 'border-red-500 bg-red-50 text-red-950',
                      !isRight && !isWrongPick && 'border-transparent bg-muted/40',
                    )}
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-border text-xs font-bold">
                      {isRight ? <Check className="size-3.5" aria-label="Correct answer" /> : isWrongPick ? <X className="size-3.5" aria-label="Your answer" /> : LETTERS[oi]}
                    </span>
                    <span>{opt}</span>
                  </li>
                )
              })}
            </ul>
            {q.explanation && (
              <p className="mt-3 rounded-xl bg-muted p-3 text-sm">
                <span className="font-semibold">Why: </span>
                {q.explanation}
              </p>
            )}
          </li>
        ))}
      </ol>

      <Link href="/smart-topics" className="pill-btn justify-center">
        Back to Smart Topics
      </Link>
    </div>
  )
}
