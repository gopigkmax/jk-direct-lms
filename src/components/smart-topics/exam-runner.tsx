'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import type { ExamResult } from '@/modules/mentorship/application/use-cases'
import { ExamResultView } from './exam-result'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

interface Q {
  id: string
  text: string
  options: string[]
}

/**
 * The exam: one attempt. Results stay hidden until you submit, then the answer
 * key and explanations appear (ExamResultView). Warns before submitting with
 * unanswered questions, since there is no second try.
 */
export function ExamRunner({ examId, title, questions, daysLeft }: { examId: string; title: string; questions: Q[]; daysLeft: number }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null))
  const [result, setResult] = useState<ExamResult | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const answered = answers.filter((a) => a !== null).length
  const left = questions.length - answered

  async function submit() {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/smart-topics/exams/${examId}/attempts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ answers }),
    })
    setBusy(false)
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      setError(body.error ?? 'Something went wrong')
      setConfirming(false)
      return
    }
    setResult((await res.json()) as ExamResult)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (result) return <ExamResultView result={result} />

  return (
    <div className="space-y-5">
      <div className="sticky top-[calc(var(--view-as-h,0px)+3.5rem)] z-10 rounded-2xl border-[1.5px] border-[#14153b] bg-white/95 p-3 backdrop-blur lg:top-[var(--view-as-h,0px)]">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span>{title}</span>
          <span>
            {answered}/{questions.length} answered
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-[#14153b] transition-all" style={{ width: `${(answered / questions.length) * 100}%` }} />
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        One attempt only · closes in {daysLeft} {daysLeft === 1 ? 'day' : 'days'} · results appear after you submit
      </p>

      <ol className="space-y-4">
        {questions.map((q, qi) => (
          <li key={q.id} className="sticker-flat p-4 sm:p-5">
            <p className="font-semibold leading-snug">
              <span className="mr-2 text-[#2757b8]">Q{qi + 1}.</span>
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
                    className={cn(
                      'flex min-h-11 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm transition',
                      chosen ? 'border-[#14153b] bg-[#2757b8]/8' : 'border-border bg-white hover:border-[#14153b]',
                    )}
                  >
                    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold', chosen ? 'bg-[#14153b] text-white' : 'bg-muted')}>
                      {LETTERS[oi]}
                    </span>
                    <span>{opt}</span>
                  </button>
                )
              })}
            </div>
          </li>
        ))}
      </ol>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {confirming ? (
        <div className="sticker p-5">
          <p className="font-semibold">
            Submit now?{left > 0 ? ` ${left} ${left === 1 ? 'question is' : 'questions are'} unanswered.` : ''}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">You only get one attempt, so you can&apos;t change your answers after this.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={submit} disabled={busy} className="pill-btn pill-btn-yellow disabled:opacity-60">
              {busy ? 'Submitting…' : 'Yes, submit'}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="inline-flex h-10 items-center rounded-full border-[1.5px] border-[#14153b] px-4 text-sm font-semibold">
              Keep going
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="pill-btn h-12 w-full justify-center text-base">
          Submit exam
        </button>
      )}
    </div>
  )
}
