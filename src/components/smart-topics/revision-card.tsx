'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, RotateCcw, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface RQ {
  id: string
  dayNumber: number
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/**
 * Questions missed in earlier days come back by themselves: tap an answer, see right/wrong at once.
 * Ones answered right leave the list. Nothing for the director to set up.
 */
export function RevisionCard({ questions }: { questions: RQ[] }) {
  const [started, setStarted] = useState(false)
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<Record<string, number>>({})
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  if (questions.length === 0) return null
  const done = i >= questions.length
  const q = questions[i]
  const chosen = q ? picked[q.id] : undefined

  async function finish() {
    setSaving(true)
    await fetch('/api/smart-topics/revision', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers: picked }) })
    setSaving(false)
    setStarted(false)
    setI(0)
    setPicked({})
    router.refresh()
  }

  if (!started) {
    return (
      <section className="sticker tape flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
        <RotateCcw className="size-6 shrink-0 text-[#2757b8]" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold tracking-tight">
            Quick <span className="serif-i">revision</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            {questions.length} {questions.length === 1 ? 'question' : 'questions'} you missed earlier. A minute now makes them stick.
          </p>
        </div>
        <button type="button" onClick={() => setStarted(true)} className="pill-btn pill-btn-yellow justify-center">
          Revise now
        </button>
      </section>
    )
  }

  return (
    <section className="sticker p-5">
      {done ? (
        <div className="text-center">
          <h2 className="text-xl font-bold tracking-tight">Revision done</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {questions.filter((x) => picked[x.id] === x.correctIndex).length} of {questions.length} right. The ones you got right won&apos;t come back.
          </p>
          <button type="button" onClick={finish} disabled={saving} className="pill-btn pill-btn-yellow mt-4 disabled:opacity-60">
            {saving ? 'Saving…' : 'Finish'}
          </button>
        </div>
      ) : (
        <>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[#2757b8] uppercase">
            From day {q.dayNumber} · {i + 1} of {questions.length}
          </p>
          <p className="mt-2 font-semibold leading-snug">{q.text}</p>
          <div className="mt-3 space-y-2">
            {q.options.map((o, oi) => {
              const right = chosen !== undefined && oi === q.correctIndex
              const wrong = chosen === oi && oi !== q.correctIndex
              return (
                <button
                  key={oi}
                  type="button"
                  disabled={chosen !== undefined}
                  onClick={() => setPicked((p) => ({ ...p, [q.id]: oi }))}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm',
                    chosen === undefined && 'border-border bg-white hover:border-[#14153b]',
                    right && 'border-emerald-600 bg-emerald-50 text-emerald-950',
                    wrong && 'border-red-500 bg-red-50 text-red-950',
                    chosen !== undefined && !right && !wrong && 'border-transparent bg-muted/40',
                  )}
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-border text-xs font-bold">
                    {right ? <Check className="size-3.5" aria-label="Correct answer" /> : wrong ? <X className="size-3.5" aria-label="Your answer" /> : LETTERS[oi]}
                  </span>
                  {o}
                </button>
              )
            })}
          </div>
          {chosen !== undefined && (
            <>
              {q.explanation && <p className="mt-3 rounded-xl bg-muted p-3 text-sm">{q.explanation}</p>}
              <button type="button" onClick={() => setI((v) => v + 1)} className="pill-btn mt-4">
                {i + 1 === questions.length ? 'See result' : 'Next'}
              </button>
            </>
          )}
        </>
      )}
    </section>
  )
}
