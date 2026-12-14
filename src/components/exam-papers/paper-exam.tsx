'use client'

import { useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import { ExamPlayer, type PlayerQuestion } from '@/components/exam-player/exam-player'
import { ScoreReport } from '@/components/smart-topics/score-report'
import type { PaperQuizResult } from '@/modules/exam-papers/application/use-cases'

/**
 * A previous year paper in the app's exam screen: a start card, the exam (one question at a time with the
 * palette, the time taken on the clock), then the result screen. It can be taken as often as you like.
 */
export function PaperExam({
  endpoint,
  title,
  questions,
  best,
  tries,
  extraBody,
  storageKey,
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
}) {
  const [stage, setStage] = useState<'start' | 'taking' | 'done'>('start')
  const [result, setResult] = useState<PaperQuizResult | null>(null)

  async function submit(answers: (number | null)[]) {
    const res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...extraBody, answers }) })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error ?? 'Something went wrong')
    }
    setResult((await res.json()) as PaperQuizResult)
    setStage('done')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const go = () => {
    setResult(null)
    setStage('taking')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (stage === 'taking') return <ExamPlayer title={title} questions={questions} onFinish={submit} storageKey={storageKey} note={`${questions.length} questions · +1 right, −⅓ wrong, 0 blank`} />

  if (stage === 'done' && result) {
    return (
      <div className="mx-auto max-w-2xl space-y-3">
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
        <button type="button" onClick={go} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border bg-surface text-base font-bold">
          <RotateCcw className="size-4" aria-hidden /> Take again
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl rounded-[22px] bg-surface p-5 text-center shadow-soft">
      <div className="mx-auto grid max-w-xs grid-cols-2 gap-3">
        <div className="rounded-2xl bg-muted/70 p-3">
          <p className="text-2xl font-semibold tabular-nums">{questions.length}</p>
          <p className="text-xs text-muted-foreground">questions</p>
        </div>
        <div className="rounded-2xl bg-muted/70 p-3">
          <p className="text-2xl font-semibold tabular-nums">{best !== null ? `${best}%` : '–'}</p>
          <p className="text-xs text-muted-foreground">{tries ? `best of ${tries}` : 'not tried yet'}</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">1 mark per right answer, ⅓ off per wrong one</p>
      <button type="button" onClick={go} className="st-start mt-5 inline-flex !h-12 w-full !rounded-full sm:!w-56">
        <Play className="size-4" aria-hidden /> Start exam
      </button>
    </div>
  )
}
