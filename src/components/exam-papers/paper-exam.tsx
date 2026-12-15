'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import { ExamPlayer, type PlayerQuestion } from '@/components/exam-player/exam-player'
import { ScoreReport } from '@/components/smart-topics/score-report'
import type { PaperQuizResult } from '@/modules/exam-papers/application/use-cases'

/** Answers are saved to the server this long after the last change. */
const SAVE_AFTER_MS = 800

/**
 * A previous year paper in the app's exam screen: a start card, the exam (one question at a time with the
 * palette and the clock), then the result screen. It can be taken as often as you like. With a time limit
 * the server keeps the clock: the paper is handed in by itself when it runs out, and only answers saved in
 * time are marked.
 */
export function PaperExam({
  endpoint,
  title,
  questions,
  best,
  tries,
  extraBody,
  storageKey,
  durationMinutes,
  startEndpoint,
  deleted = 0,
}: {
  endpoint: string
  title: string
  questions: PlayerQuestion[]
  best: number | null
  tries: number
  /** Sent with the answers (which paper, or a mixed quiz's question ids). */
  extraBody: Record<string, unknown>
  /** Keeps the answers across a reload. */
  storageKey: string
  /** The time limit; with `startEndpoint`, the paper is timed. */
  durationMinutes?: number | null
  startEndpoint?: string
  /** Questions PSC deleted from its final key: not asked, not marked. */
  deleted?: number
}) {
  const [stage, setStage] = useState<'start' | 'taking' | 'done'>('start')
  const [result, setResult] = useState<PaperQuizResult | null>(null)
  const [clock, setClock] = useState<{ startId: string; secondsLeft: number } | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const timed = !!durationMinutes && !!startEndpoint

  useEffect(() => () => clearTimeout(saveTimer.current), [])

  const save = useCallback(
    (answers: (number | null)[]) => {
      if (!startEndpoint) return
      clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => {
        // Best effort: the hand-in carries the answers too.
        fetch(startEndpoint, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers }) }).catch(() => {})
      }, SAVE_AFTER_MS)
    },
    [startEndpoint],
  )

  async function submit(answers: (number | null)[]) {
    clearTimeout(saveTimer.current)
    const res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...extraBody, answers }) })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error ?? 'Something went wrong')
    }
    setResult((await res.json()) as PaperQuizResult)
    setStage('done')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function go() {
    setError(null)
    if (timed) {
      setStarting(true)
      try {
        const res = await fetch(startEndpoint, { method: 'POST' })
        const body = (await res.json().catch(() => ({}))) as { startId?: string; secondsLeft?: number; answers?: (number | null)[]; error?: string }
        if (!res.ok || !body.startId) throw new Error(body.error ?? 'Could not start the paper')
        // Going on from another device: bring the saved answers to this one.
        const local = `${storageKey}:${body.startId}`
        if (body.answers?.some((a) => a !== null) && !localStorage.getItem(local)) localStorage.setItem(local, JSON.stringify(body.answers))
        setClock({ startId: body.startId, secondsLeft: body.secondsLeft ?? 0 })
      } catch (e) {
        return setError(e instanceof Error ? e.message : 'Could not start the paper')
      } finally {
        setStarting(false)
      }
    }
    setResult(null)
    setStage('taking')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const rules = `${questions.length} questions · +1 right, −⅓ wrong, 0 blank`
  if (stage === 'taking')
    return (
      <ExamPlayer
        key={clock?.startId}
        title={title}
        questions={questions}
        onFinish={submit}
        storageKey={clock ? `${storageKey}:${clock.startId}` : storageKey}
        secondsLeft={clock?.secondsLeft}
        onAnswers={timed ? save : undefined}
        note={rules}
      />
    )

  if (stage === 'done' && result) {
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        {result.late && <p className="rounded-2xl bg-butter p-4 text-sm font-semibold text-fg">The time was over when your paper arrived, so the answers saved in time were marked.</p>}
        <ScoreReport
          title={title}
          marks={result.score}
          total={result.total}
          pct={result.total ? Math.max(0, Math.round((result.score / result.total) * 100)) : 0}
          correct={result.correct}
          wrong={result.wrong}
          skipped={result.unanswered}
          rows={result.review.map((q) => ({ ...q, right: q.chosen === q.correctIndex, skipped: q.chosen === null }))}
        />
        <button type="button" disabled={starting} onClick={go} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border bg-surface text-base font-bold disabled:opacity-60">
          <RotateCcw className="size-4" aria-hidden /> Take again
        </button>
        {error && <p role="alert" className="text-center text-sm text-red-600">{error}</p>}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl rounded-[22px] bg-surface p-5 text-center shadow-soft">
      <div className={`mx-auto grid gap-3 ${timed ? 'max-w-sm grid-cols-3' : 'max-w-xs grid-cols-2'}`}>
        <div className="rounded-2xl bg-muted/70 p-3">
          <p className="text-2xl font-semibold tabular-nums">{questions.length}</p>
          <p className="text-xs text-muted-foreground">questions</p>
        </div>
        {timed && (
          <div className="rounded-2xl bg-muted/70 p-3">
            <p className="text-2xl font-semibold tabular-nums">{durationMinutes}</p>
            <p className="text-xs text-muted-foreground">minutes</p>
          </div>
        )}
        <div className="rounded-2xl bg-muted/70 p-3">
          <p className="text-2xl font-semibold tabular-nums">{best !== null ? `${best}%` : '–'}</p>
          <p className="text-xs text-muted-foreground">{tries ? `best of ${tries}` : 'not tried yet'}</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">1 mark per right answer, ⅓ off per wrong one</p>
      {deleted > 0 && <p className="mt-1 text-sm text-muted-foreground">{deleted} {deleted === 1 ? 'question' : 'questions'} deleted in PSC’s final key: left out</p>}
      <button type="button" disabled={starting} onClick={go} className="st-start mt-5 inline-flex !h-12 w-full !rounded-full disabled:opacity-60 sm:!w-56">
        <Play className="size-4" aria-hidden /> Start exam
      </button>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  )
}
