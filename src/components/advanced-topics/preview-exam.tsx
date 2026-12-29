'use client'

import { useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import { ExamPlayer } from '@/components/exam-player/exam-player'
import { ExamReview } from '@/components/advanced-topics/review'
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

/** The director tries a topic (or a monthly exam) exactly as a student sees it. Marked in the browser; nothing is saved. */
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
    <div>
      <button type="button" onClick={start} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--pc-tan)] px-6 text-base font-extrabold text-[color:var(--pc-on-color)] transition hover:opacity-85">
        {result ? <RotateCcw className="size-5" aria-hidden /> : <Play className="size-5" aria-hidden />}
        {result ? 'Try the exam again' : 'Try the exam'}
      </button>
      <p className="mt-1.5 text-center text-xs font-semibold text-muted-foreground">As students see it. Nothing is saved.</p>
      {result && <ExamReview result={result} title={title} onRetry={start} onClose={() => setResult(null)} />}
    </div>
  )
}
