'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Library, Loader2 } from 'lucide-react'
import type { ExamFromBankResult } from '@/modules/mentorship/application/use-cases'

/** Director: fill this exam from the question bank. Only the exam's own topics give questions, weighted per the plan. */
export function ExamFromBank({ endpoint, covers, weighted }: { endpoint: string; covers: string; weighted: boolean }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ExamFromBankResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function run() {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const res = await fetch(endpoint, { method: 'POST' })
      const body = (await res.json().catch(() => ({}))) as ExamFromBankResult & { error?: string }
      if (!res.ok) throw new Error(body.error ?? 'That did not work. Try again.')
      setResult(body)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const missing = result?.short.reduce((n, s) => n + s.missing, 0) ?? 0
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-sm font-bold">Generate from the question bank</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Takes approved, unused questions from {covers} only{weighted ? ', a share from each topic by its weight' : ', the same number from each topic'}. Press again after approving more to top up.
      </p>
      <button type="button" onClick={run} disabled={busy} className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-night px-4 text-[13px] font-bold text-on-night disabled:opacity-50">
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Library className="size-4" aria-hidden />}
        {busy ? 'Filling…' : 'Generate exam'}
      </button>
      {result && (
        <p role="status" className="mt-2 text-sm font-semibold text-emerald-700">
          {result.added} questions added{missing > 0 ? ` · ${missing} still missing: those topics need more approved questions` : ''}
          {result.waiting > 0 ? ` · ${result.waiting} of its topics waiting for approval were left out` : ''}.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
