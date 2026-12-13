'use client'

import { useCallback, useState } from 'react'
import type { ExamResult } from '@/modules/mentorship/application/use-cases'
import { ExamPlayer } from '@/components/exam-player/exam-player'
import { ExamResultView } from './exam-result'
import type { MlText } from '@/modules/mentorship/domain/bilingual'

interface Q {
  id: string
  text: string
  options: string[]
  ml?: MlText
}

/**
 * A Smart Topics exam in the app's exam screen: one attempt, results hidden until Finish, then the answer
 * key and explanations appear (ExamResultView). Answers are kept in the browser across a reload.
 * A mega exam has a clock (`secondsLeft`, from the server) that runs only while the exam is on screen: the
 * page reports the seconds that ran, so leaving the page pauses it and coming back carries on.
 */
export function ExamRunner({ examId, title, questions, daysLeft, secondsLeft }: { examId: string; title: string; questions: Q[]; daysLeft: number; secondsLeft: number | null }) {
  const [result, setResult] = useState<ExamResult | null>(null)

  const reportSeconds = useCallback(
    (seconds: number) => {
      // keepalive: the last report goes out even when the page is being closed.
      void fetch(`/api/smart-topics/exams/${examId}/tick`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ seconds }), keepalive: true }).catch(() => {})
    },
    [examId],
  )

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
      secondsLeft={secondsLeft ?? undefined}
      pauseWhenHidden={secondsLeft !== null}
      onActiveSeconds={secondsLeft !== null ? reportSeconds : undefined}
      note={
        secondsLeft !== null
          ? `${questions.length} questions · +1 right, −⅓ wrong, 0 blank · the clock pauses if you leave this page · one attempt only`
          : `One attempt only · +1 right, −⅓ wrong, 0 blank · closes in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} · results appear after you finish`
      }
      confirmText="You only get one attempt, so you can't change your answers after this."
    />
  )
}
