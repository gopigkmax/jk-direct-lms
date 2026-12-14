'use client'

import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { inLanguage, QuestionLanguageToggle, useStudyLanguage } from '@/components/study-language'
import { splitAtBlank } from '@/modules/mentorship/domain/blank-answer'
import type { MlText } from '@/modules/mentorship/domain/bilingual'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export interface ReportRow {
  text: string
  /** Empty for a fill-in-the-blank question. */
  options: string[]
  correctIndex: number
  /** The chosen option; null when skipped (and for a blank). */
  chosen: number | null
  right: boolean
  skipped: boolean
  explanation: string | null
  ml?: MlText
  /** A blank: what was typed, and the answer that fills the gap. */
  typed?: string | null
  answer?: string
}

const toneFor = (pct: number) =>
  pct >= 75 ? { ring: '#10b981', label: pct === 100 ? 'Perfect paper' : 'Excellent work' } : pct >= 40 ? { ring: '#f2b705', label: 'Good effort, keep going' } : { ring: '#f0507b', label: 'Revise and try the next one' }

/** The one result screen: the score ring and marks, right/wrong/skipped, then the mistakes (or all) with why. */
export function ScoreReport({
  title,
  marks,
  total,
  pct,
  correct,
  wrong,
  skipped,
  rows,
  children,
}: {
  title: string
  marks: number
  total: number
  pct: number
  correct: number
  wrong: number
  skipped: number
  rows: ReportRow[]
  /** Sits between the score and the questions (points, streak and so on). */
  children?: React.ReactNode
}) {
  const [filter, setFilter] = useState<'mistakes' | 'all'>('mistakes')
  const [language] = useStudyLanguage()
  const numbered = rows.map((r, i) => ({ ...r, n: i + 1 }))
  const mistakes = numbered.filter((r) => !r.right)
  const shown = filter === 'mistakes' ? mistakes : numbered
  const tone = toneFor(pct)
  const R = 52
  const C = 2 * Math.PI * R
  const marksText = Number.isInteger(marks) ? String(marks) : marks.toFixed(2).replace(/\.?0+$/, '')

  return (
    <div className="space-y-3 sm:space-y-5">
      <section className="overflow-hidden rounded-[1.75rem] bg-night text-on-night shadow-soft">
        <p className="truncate px-5 pt-4 text-center text-xs font-semibold opacity-70">{title}</p>
        <div className="flex items-center justify-center gap-5 px-4 pt-3 pb-4 sm:gap-8 sm:px-7 sm:pb-6">
          <div className="relative size-28 shrink-0 sm:size-36" role="img" aria-label={`${pct} percent`}>
            <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
              <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="10" />
              <circle cx="60" cy="60" r={R} fill="none" stroke={tone.ring} strokeWidth="10" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(100, Math.max(0, pct)) / 100)} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
              {pct}
              <span className="text-base opacity-70">%</span>
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold opacity-70">Your marks</p>
            <p className="mt-0.5 text-5xl leading-none font-bold tracking-tight tabular-nums">
              {marksText}
              <span className="text-2xl font-semibold opacity-60"> / {total}</span>
            </p>
            <p className="mt-2 text-sm font-semibold" style={{ color: tone.ring }}>
              {tone.label}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-px bg-white/10 text-center">
          {[
            { k: 'Right', v: correct, c: '#34d399' },
            { k: 'Wrong', v: wrong, c: '#fb7185' },
            { k: 'Skipped', v: skipped, c: '#cbd5e1' },
          ].map((x) => (
            <div key={x.k} className="flex flex-col bg-night px-2 py-2.5 sm:py-3.5">
              <dt className="order-2 mt-1 text-xs font-semibold opacity-75">{x.k}</dt>
              <dd className="order-1 text-2xl leading-none font-bold tabular-nums" style={{ color: x.c }}>
                {x.v}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {children}

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex rounded-full border-[1.5px] border-[#14153b] p-0.5 text-sm font-semibold" role="group" aria-label="Show">
          {(['mistakes', 'all'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f} className={cn('h-9 rounded-full px-4', filter === f ? 'bg-night text-on-night' : 'text-[#14153b]')}>
              {f === 'mistakes' ? `Mistakes (${mistakes.length})` : `All (${numbered.length})`}
            </button>
          ))}
        </div>
        <QuestionLanguageToggle hasMl={rows.some((r) => r.ml)} />
      </div>

      {shown.length === 0 && <p className="sticker-flat p-6 text-center text-sm text-muted-foreground">No mistakes. A perfect paper. 🎯</p>}

      <ol className="space-y-2.5 sm:space-y-4">
        {shown.map((row) => {
          const q = inLanguage(row, language)
          const inMl = language === 'ml' && Boolean(row.ml)
          const blank = q.options.length === 0
          const { before, after } = splitAtBlank(q.text)
          return (
            <li key={q.n} lang={inMl ? 'ml' : 'en'} className={cn('sticker-flat p-3.5 sm:p-5', inMl && 'ml')}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#2757b8]">Question {q.n}</span>
                <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-bold', q.right ? 'bg-emerald-100 text-emerald-800' : q.skipped ? 'bg-slate-100 text-slate-700' : 'bg-red-100 text-red-800')}>
                  {q.right ? 'Correct' : q.skipped ? 'Skipped' : 'Wrong'}
                </span>
              </div>
              {blank ? (
                <>
                  <p className="leading-relaxed font-semibold">
                    {before}
                    <b className="rounded bg-emerald-100 px-1 text-emerald-900">{q.answer}</b>
                    {after}
                  </p>
                  {!q.right && !q.skipped && (
                    <p className="mt-1.5 text-sm text-red-700">
                      You wrote <s>{q.typed}</s>
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="leading-snug font-semibold">{q.text}</p>
                  <ul className="mt-2.5 space-y-1.5 sm:space-y-2">
                    {q.options.map((opt, oi) => {
                      const isRight = oi === q.correctIndex
                      const isWrongPick = oi === q.chosen && !isRight
                      return (
                        <li
                          key={oi}
                          className={cn(
                            'flex items-center gap-3 rounded-xl border-2 px-3 py-1.5 text-sm sm:py-2',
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
                </>
              )}
              {q.explanation && (
                <p className="mt-2.5 rounded-xl bg-muted p-2.5 text-sm">
                  <span className="font-semibold">Why: </span>
                  {q.explanation}
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
