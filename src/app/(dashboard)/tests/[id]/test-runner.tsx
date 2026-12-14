'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface PublicQuestion {
  id: string
  text: string
  options: string[]
}

interface Result {
  score: number
  total: number
  correct: number
  wrong: number
  unanswered: number
  review: { correctIndex: number; explanation: string | null; chosen: number | null }[]
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/** The student-facing test: tap an answer, watch progress, submit, see the key. */
export function TestRunner({ testId, questions, taken, canRetake }: { testId: string; questions: PublicQuestion[]; taken: Result | null; canRetake: boolean }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map((_, i) => taken?.review[i]?.chosen ?? null))
  const [result, setResult] = useState<Result | null>(taken)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const answered = answers.filter((a) => a !== null).length

  async function submit() {
    setError(null)
    setSubmitting(true)
    const res = await fetch(`/api/tests/${testId}/attempts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ answers }),
    })
    setSubmitting(false)
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      setError(body.error ?? 'Something went wrong')
      return
    }
    setResult((await res.json()) as Result)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function retake() {
    setAnswers(questions.map(() => null))
    setResult(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="space-y-5">
      {result ? (
        <div className="rounded-3xl bg-lilac p-6 text-center text-fg">
          <p className="text-xs font-semibold text-fg">Your score</p>
          <p className="mt-1 text-5xl font-semibold">
            {result.score}
            <span className="text-2xl font-semibold text-fg-2"> / {result.total}</span>
          </p>
          <p className="mt-2 text-sm text-fg-2">
            {result.correct} right · {result.wrong} wrong · {result.unanswered} skipped
          </p>
          {canRetake && (
            <Button onClick={retake} className="mt-4 bg-[#f2b705] text-[#14153b] hover:bg-[#f2b705]/90">
              Try again
            </Button>
          )}
        </div>
      ) : (
        <div className="sticky top-[calc(var(--view-as-h,0px)+var(--bar-h)+0.5rem)] z-10 rounded-2xl border bg-background/95 p-3 backdrop-blur">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>
              {answered} of {questions.length} answered
            </span>
            <span>{Math.round((answered / questions.length) * 100)}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-[#f2b705] transition-all"
              style={{ width: `${(answered / questions.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      <ol className="space-y-4">
        {questions.map((q, qi) => {
          const review = result?.review[qi]
          return (
            <li key={q.id} className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
              <p className="font-semibold leading-snug">
                <span className="mr-2 text-[#2757b8]">Q{qi + 1}.</span>
                {q.text}
              </p>
              <div className="mt-3 space-y-2">
                {q.options.map((opt, oi) => {
                  const chosen = answers[qi] === oi
                  const isRight = review?.correctIndex === oi
                  const isWrongPick = review && review.chosen === oi && !isRight
                  return (
                    <button
                      key={oi}
                      type="button"
                      disabled={Boolean(result)}
                      onClick={() => setAnswers((a) => a.map((v, i) => (i === qi ? (v === oi ? null : oi) : v)))}
                      className={cn(
                        'flex min-h-11 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm transition',
                        !result && chosen && 'border-[#2757b8] bg-[#2757b8]/10',
                        !result && !chosen && 'hover:border-[#f2b705]',
                        isRight && 'border-emerald-500 bg-emerald-50 text-emerald-900',
                        isWrongPick && 'border-red-500 bg-red-50 text-red-900',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                          chosen && !result ? 'bg-[#2757b8] text-white' : 'bg-muted',
                        )}
                      >
                        {isRight ? <Check className="size-4" aria-hidden /> : isWrongPick ? <X className="size-4" aria-hidden /> : LETTERS[oi]}
                      </span>
                      <span>{opt}</span>
                    </button>
                  )
                })}
              </div>
              {review?.explanation && (
                <p className="mt-3 rounded-xl bg-muted p-3 text-sm">
                  <span className="font-semibold">Why: </span>
                  {review.explanation}
                </p>
              )}
            </li>
          )
        })}
      </ol>

      {!result && (
        <div className="space-y-2">
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button
            onClick={submit}
            disabled={submitting || answered === 0}
            className="h-12 w-full bg-night text-base font-semibold text-on-night hover:opacity-90"
          >
            {submitting ? 'Submitting…' : 'Submit test'}
          </Button>
        </div>
      )}
    </div>
  )
}

/** Manager-only: adds a multiple-choice question with the right answer and a why. */
export function AddQuestionForm({ testId }: { testId: string }) {
  const [text, setText] = useState('')
  const [options, setOptions] = useState(['', '', '', ''])
  const [correct, setCorrect] = useState(0)
  const [explanation, setExplanation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    // The correct pick is an index into the NON-blank choices, so recompute it.
    const kept = options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o)
    const correctIndex = kept.findIndex((x) => x.i === correct)
    const res = await fetch(`/api/tests/${testId}/questions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, options: kept.map((x) => x.o), correctIndex, explanation }),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      setError(body.error ?? 'Something went wrong')
      return
    }
    setText('')
    setOptions(['', '', '', ''])
    setCorrect(0)
    setExplanation('')
    startTransition(() => router.refresh())
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-2xl border-2 border-dashed p-4">
      <p className="text-sm font-semibold">Add a question</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Question"
        rows={2}
        className="w-full rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {options.map((o, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            type="radio"
            name="correct"
            checked={correct === i}
            onChange={() => setCorrect(i)}
            aria-label={`Choice ${LETTERS[i]} is correct`}
            className="size-4 accent-[#2757b8]"
          />
          <Input
            value={o}
            onChange={(e) => setOptions((all) => all.map((v, j) => (j === i ? e.target.value : v)))}
            placeholder={`Choice ${LETTERS[i]}`}
          />
        </div>
      ))}
      <p className="text-xs text-muted-foreground">Tick the circle beside the correct choice.</p>
      <Input value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Why it’s right (optional)" />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" disabled={isPending || text.trim().length === 0}>
        Add question
      </Button>
    </form>
  )
}
