'use client'

import Link from 'next/link'
import type { ExamResult } from '@/modules/mentorship/application/use-cases'
import { percent } from '@/modules/mentorship/application/use-cases'
import { ScoreReport } from './score-report'

/** The score, then the mistakes: what you chose, what was right, and why. */
export function ExamResultView({ result }: { result: ExamResult }) {
  return (
    <div className="space-y-5">
      <ScoreReport
        title={result.slot.title}
        marks={result.score}
        total={result.total}
        pct={percent(result.score, result.total)}
        correct={result.correct}
        wrong={result.wrong}
        skipped={result.unanswered}
        rows={result.review.map((q) => ({ ...q, right: q.chosen === q.correctIndex, skipped: q.chosen === null }))}
      />
      <Link href="/smart-topics" className="pill-btn justify-center">
        Back to Smart Topics
      </Link>
    </div>
  )
}
