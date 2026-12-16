'use client'

import { useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import { ExamPlayer } from '@/components/exam-player/exam-player'
import { ExamReview } from '@/components/crash-course/review'
import { scoreAttempt } from '@/modules/tests/domain/mock-test'
import type { TaskExamResult } from '@/modules/tasks/application/use-cases'
import type { MlText } from '@/modules/mentorship/domain/bilingual'

export interface PreviewQuestion {
  id: string
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
  ml?: MlText
}

/** The director tries a topic exactly as a student sees it. Marked in the browser; nothing is saved. */
export function PreviewExam({ title, minutes, questions }: { title: string; minutes: number; questions: PreviewQuestion[] }) {
  const [taking, setTaking] = useState(false)
  const [result, setResult] = useState<(TaskExamResult & { secondsTaken: number }) | null>(null)
  const [startedAt, setStartedAt] = useState(0)

  async function finish(answers: (number | null)[]) {
    setResult({ ...scoreAttempt(questions, answers), secondsTaken: Math.min(minutes * 60, Math.round((Date.now() - startedAt) / 1000)), review: questions.map((q, i) => ({ text: q.text, options: q.options, correctIndex: q.correctIndex, chosen: answers[i] ?? null, explanation: q.explanation, ml: q.ml })) })
    setTaking(false)
  }

  if (taking) return <ExamPlayer title={title} questions={questions.map(({ id, text, options, ml }) => ({ id, text, options, ml }))} onFinish={finish} secondsLeft={minutes * 60} confirmText="This is your preview: nothing is saved." />

  const start = () => {
    setStartedAt(Date.now())
    setResult(null)
    setTaking(true)
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-3xl bg-surface p-3 shadow-soft sm:p-4">
        <p className="text-sm font-bold">
          {questions.length} questions · {minutes} min
          <span className="block text-xs font-semibold text-muted-foreground">Not saved</span>
        </p>
        <button type="button" onClick={start} className="pill-btn pill-btn-yellow inline-flex h-11 shrink-0 items-center gap-2 px-5 text-sm">
          {result ? <RotateCcw className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          {result ? 'Again' : 'Start'}
        </button>
      </div>
      {result && <ExamReview result={result} title={title} onRetry={start} />}
    </div>
  )
}
