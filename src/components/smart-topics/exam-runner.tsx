'use client'

import { useState } from 'react'
import type { ExamResult } from '@/modules/mentorship/application/use-cases'
import { ExamPlayer } from '@/components/exam-player/exam-player'
import { ExamResultView } from './exam-result'

interface Q {
  id: string
  text: string
  options: string[]
}

/**
 * A Smart Topics exam in the app's exam screen: one attempt, results hidden until Finish, then the answer
 * key and explanations appear (ExamResultView). Answers are kept in the browser across a reload.
 */
export function ExamRunner({ examId, title, questions, daysLeft }: { examId: string; title: string; questions: Q[]; daysLeft: number }) {
  const [result, setResult] = useState<ExamResult | null>(null)

  async function submit(answers: (number | null)[]) {
    const res = await fetch(`/api/smart-topics/exams/${examId}/attempts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ answers }),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error ?? 'Something went wrong')
    }
    setResult((await res.json()) as ExamResult)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (result) return <div className="mx-auto max-w-2xl"><ExamResultView result={result} /></div>

  return (
    <ExamPlayer
      title={title}
      questions={questions}
      onFinish={submit}
      storageKey={`st-exam:${examId}`}
      note={`One attempt only · closes in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} · results appear after you finish`}
      confirmText="You only get one attempt, so you can't change your answers after this."
    />
  )
}
