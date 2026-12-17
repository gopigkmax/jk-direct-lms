'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Loader2, RotateCcw } from 'lucide-react'
import { ExamPlayer, type PlayerQuestion } from '@/components/exam-player/exam-player'
import { ExamReview } from '@/components/crash-course/review'
import { box, call, soft } from '@/components/crash-course/shared'
import { cn } from '@/lib/utils'
import type { CrashResult } from '@/modules/crash-course/application/crash-course'

const Loading = () => (
  <div className={cn(box, 'flex justify-center p-10')}>
    <Loader2 className="size-7 animate-spin text-[#1e3a8a]" role="status" aria-label="Opening the exam" />
  </div>
)

interface Props {
  topicId: string
  /** Where this browser keeps the chosen answers. */
  storageKey: string
  title: string
  questions: PlayerQuestion[]
}

/**
 * The counted exam. The time left lives on the server and runs only while this screen is open: it is asked
 * for on opening (a page kept from before could hold an old figure) and the seconds spent are reported back.
 */
export function CrashExam({ topicId, storageKey, oldStorageKey, title, questions, secondsLeft }: Props & { oldStorageKey?: string; /** As the page was built: used if asking again fails. */ secondsLeft: number }) {
  const [left, setLeft] = useState<number | null>(null)
  const [result, setResult] = useState<CrashResult | null>(null)
  const router = useRouter()
  const api = `/api/crash-course/topics/${topicId}/exam`

  useEffect(() => {
    let gone = false
    call(`${api}/tick`, 'POST', { seconds: 0 })
      .then((d) => !gone && setLeft((d as { secondsLeft: number }).secondsLeft))
      // A weak connection must not keep a student out of their exam.
      .catch(() => !gone && setLeft(secondsLeft))
    return () => {
      gone = true
    }
  }, [api, secondsLeft])

  const report = useCallback(
    (seconds: number) => {
      // keepalive: the last report goes out even when the page is being closed.
      void fetch(`${api}/tick`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ seconds }), keepalive: true }).catch(() => {})
    },
    [api],
  )

  async function submit(answers: (number | null)[]) {
    setResult((await call(`${api}/submit`, 'POST', { answers })) as CrashResult)
    router.refresh()
  }

  if (result) return <ExamReview result={result} title={title} reattemptHref={`/crash-course/${topicId}?reattempt=1`} />
  if (left === null) return <Loading />
  return (
    <ExamPlayer
      title={title}
      questions={questions}
      onFinish={submit}
      secondsLeft={left}
      pauseWhenHidden
      onActiveSeconds={report}
      storageKey={storageKey}
      oldStorageKey={oldStorageKey}
      note="The clock pauses if you leave this screen."
      confirmText="Your marks come from this first attempt: you can't change your answers after this."
    />
  )
}

/**
 * Writing a handed-in exam again. Nothing is sent to the server, so nothing is marked or published. The time
 * left and the answers are kept in this browser, so leaving pauses it here too.
 */
export function PracticeExam({ topicId, storageKey, title, questions, minutes }: Props & { minutes: number }) {
  const timeKey = `${storageKey}:left`
  const [left, setLeft] = useState<number | null>(null)
  const [finished, setFinished] = useState(false)
  /** The player reports once more as it closes: that must not bring the cleared time back. */
  const over = useRef(false)
  const remaining = useRef(0)

  useEffect(() => {
    // After hydration, so server and browser agree first.
    const t = setTimeout(() => {
      let saved = 0
      try {
        saved = Number(localStorage.getItem(timeKey))
      } catch {
        /* storage blocked: the full time */
      }
      remaining.current = saved > 0 ? saved : minutes * 60
      setLeft(remaining.current)
    }, 0)
    return () => clearTimeout(t)
  }, [timeKey, minutes])

  const report = useCallback(
    (seconds: number) => {
      if (over.current) return
      remaining.current = Math.max(0, remaining.current - seconds)
      try {
        localStorage.setItem(timeKey, String(remaining.current))
      } catch {
        /* storage blocked */
      }
    },
    [timeKey],
  )

  async function finish() {
    over.current = true
    try {
      localStorage.removeItem(timeKey)
    } catch {
      /* storage blocked */
    }
    setFinished(true)
  }

  function again() {
    over.current = false
    remaining.current = minutes * 60
    setLeft(remaining.current)
    setFinished(false)
  }

  if (finished)
    return (
      <div className={cn(box, 'mx-auto max-w-md p-6 text-center')}>
        <CheckCircle2 className="mx-auto size-12 text-emerald-600" aria-hidden />
        <h2 className="mt-3 text-xl font-extrabold">Reattempt finished</h2>
        <p className="mt-1 text-sm font-semibold text-muted-foreground">Your marks stay as your first attempt.</p>
        <button type="button" onClick={again} className="pill-btn pill-btn-yellow mt-5 inline-flex h-12 w-full items-center justify-center gap-2">
          <RotateCcw className="size-4" aria-hidden /> Reattempt
        </button>
        <Link href={`/crash-course/${topicId}`} className={cn(soft, 'mt-2 w-full')}>
          Review
        </Link>
        <Link href="/crash-course" className="mt-3 inline-block text-sm font-bold text-[#1b3380]">
          Back to topics
        </Link>
      </div>
    )
  if (left === null) return <Loading />
  return <ExamPlayer title={title} questions={questions} onFinish={finish} secondsLeft={left} pauseWhenHidden onActiveSeconds={report} storageKey={storageKey} note="Reattempt for practice. Your marks do not change." confirmText="This is a reattempt: your marks stay as your first attempt." />
}
