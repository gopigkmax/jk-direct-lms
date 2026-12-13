'use client'

import { useState } from 'react'
import { Loader2, Play, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ExamResult } from '@/components/tasks/task-exam'
import type { QuizResult } from '@/modules/subjects/application/use-cases'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/**
 * A practice quiz: a start card, then every question on one page, then the marks and the answer
 * key. Untimed, and it can be taken again — the best score is what the subject list shows.
 */
export function QuizPlayer({
  endpoint,
  questions,
  best,
  tries,
  accent,
  extraBody,
}: {
  endpoint: string
  questions: { id: string; text: string; options: string[] }[]
  best: number | null
  tries: number
  /** The subject's colour class for buttons and the chosen answer. */
  accent: string
  /** Sent with the answers (e.g. which paper, or a mixed quiz's question ids). */
  extraBody?: Record<string, unknown>
}) {
  const [stage, setStage] = useState<'start' | 'taking' | 'done'>('start')
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null))
  const [result, setResult] = useState<QuizResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const answered = answers.filter((a) => a !== null).length

  async function submit() {
    setBusy(true)
    setError(null)
    const res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...extraBody, answers }) })
    setBusy(false)
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { error?: string }
      return setError(b.error ?? 'Something went wrong')
    }
    setResult((await res.json()) as QuizResult)
    setStage('done')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function again() {
    setAnswers(questions.map(() => null))
    setResult(null)
    setStage('taking')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (stage === 'start') {
    return (
      <div className="rounded-[22px] bg-surface p-5 text-center shadow-[0_1px_3px_rgba(16,40,32,0.06)] ring-1 ring-[#e2ebe7] sm:p-6">
        <div className="mx-auto grid max-w-xs grid-cols-2 gap-3">
          <div className="rounded-2xl bg-muted/70 p-3">
            <p className="text-2xl font-semibold">{questions.length}</p>
            <p className="text-xs text-muted-foreground">questions</p>
          </div>
          <div className="rounded-2xl bg-muted/70 p-3">
            <p className="text-2xl font-semibold">{best !== null ? `${best}%` : '–'}</p>
            <p className="text-xs text-muted-foreground">{tries ? `best of ${tries}` : 'not tried yet'}</p>
          </div>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">1 mark per right answer, ⅓ off per wrong one</p>
        <button type="button" onClick={() => setStage('taking')} className={cn('mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-base font-bold text-white sm:w-56', accent)}>
          <Play className="size-4" aria-hidden /> {tries ? 'Take again' : 'Start'}
        </button>
      </div>
    )
  }

  if (stage === 'done' && result) {
    return (
      <div className="space-y-4">
        <ExamResult result={result} />
        <button type="button" onClick={again} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border bg-surface text-base font-bold">
          <RotateCcw className="size-4" aria-hidden /> Try again
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="sticky top-[calc(var(--view-as-h,0px)+3.75rem)] z-10 rounded-2xl bg-surface p-3 ring-1 ring-[#e2ebe7] backdrop-blur lg:top-[calc(var(--view-as-h,0px)+0.75rem)]">
        <div className="flex items-center justify-between text-sm font-semibold">
          <span>
            {answered}/{questions.length} answered
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className={cn('h-full rounded-full transition-all', accent)} style={{ width: `${(answered / Math.max(1, questions.length)) * 100}%` }} />
        </div>
      </div>
      <ol className="space-y-3">
        {questions.map((q, qi) => (
          <li key={q.id} className="rounded-[20px] bg-surface p-4 ring-1 ring-[#e2ebe7] sm:p-5">
            <p className="font-semibold leading-snug">
              <span className="mr-2 text-muted-foreground">{qi + 1}.</span>
              {q.text}
            </p>
            <div className="mt-3 space-y-2" role="radiogroup" aria-label={`Question ${qi + 1}`}>
              {q.options.map((opt, oi) => {
                const chosen = answers[qi] === oi
                return (
                  <button
                    key={oi}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    onClick={() => setAnswers((a) => a.map((v, i) => (i === qi ? (v === oi ? null : oi) : v)))}
                    className={cn('flex min-h-11 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm transition', chosen ? 'border-[#13231e] bg-[#13231e]/[0.04]' : 'border-border hover:border-[#13231e]/40')}
                  >
                    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold', chosen ? cn(accent, 'text-white') : 'bg-muted')}>{LETTERS[oi]}</span>
                    <span>{opt}</span>
                  </button>
                )
              })}
            </div>
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button type="button" onClick={submit} disabled={busy} className={cn('inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-base font-bold text-white disabled:opacity-60', accent)}>
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Submit {answered < questions.length ? `· ${questions.length - answered} left` : ''}
      </button>
    </div>
  )
}
