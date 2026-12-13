'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ExamResult } from '@/modules/mentorship/application/use-cases'
import { percent } from '@/modules/mentorship/application/use-cases'
import { inLanguage, LanguageToggle, useStudyLanguage } from '@/components/study-language'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/** The score, then the mistakes: what you chose, what was right, and why. */
export function ExamResultView({ result }: { result: ExamResult }) {
  const [filter, setFilter] = useState<'mistakes' | 'all'>('mistakes')
  const rows = result.review.map((q, i) => ({ ...q, n: i + 1, right: q.chosen === q.correctIndex }))
  const mistakes = rows.filter((r) => !r.right)
  const shown = filter === 'mistakes' ? mistakes : rows
  const pct = percent(result.score, result.total)
  const [language, chooseLanguage] = useStudyLanguage()

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-surface p-6 text-center sm:p-8">
        <p className="text-[11px] font-semibold text-[#2757b8]">{result.slot.title}</p>
        <p className="mt-2 text-6xl font-bold tracking-tight">
          {pct}
          <span className="text-3xl text-muted-foreground">%</span>
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {result.score} of {result.total} marks · {result.correct} right · {result.wrong} wrong · {result.unanswered} skipped
        </p>
        <p className="mt-3 text-xs text-muted-foreground">1 mark for each right answer, ⅓ off for each wrong one</p>
      </section>

      {rows.some((r) => r.ml) && (
        <div className="flex justify-end">
          <LanguageToggle value={language} onChange={chooseLanguage} label="Question language" />
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight">
          {filter === 'mistakes' ? (
            <>
              Your <span className="serif-i">mistakes</span> ({mistakes.length})
            </>
          ) : (
            <>
              All <span className="serif-i">questions</span> ({rows.length})
            </>
          )}
        </h2>
        <div className="flex rounded-full border-[1.5px] border-[#14153b] p-0.5 text-xs font-semibold" role="group" aria-label="Show">
          {(['mistakes', 'all'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={cn('rounded-full px-3 py-1.5 capitalize', filter === f ? 'bg-night text-on-night' : 'text-[#14153b]')}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 && (
        <p className="sticker-flat p-6 text-center text-sm text-muted-foreground">No mistakes. A perfect paper. 🎯</p>
      )}

      <ol className="space-y-4">
        {shown.map((row) => inLanguage(row, language)).map((q) => (
          <li key={q.n} lang={language === 'ml' && q.ml ? 'ml' : 'en'} className={cn('sticker-flat p-4 sm:p-5', language === 'ml' && q.ml && 'ml')}>
            <p className="font-semibold leading-snug">
              <span className="mr-2 text-[#2757b8]">Q{q.n}.</span>
              {q.text}
            </p>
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
            {q.chosen === null && <p className="mt-2 text-xs font-medium text-muted-foreground">You skipped this one.</p>}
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
