'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Languages, Loader2 } from 'lucide-react'

async function post<T>(url: string, body: object): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok || !data) throw new Error(data?.error ?? 'That did not work. Try again.')
  return data
}

/**
 * Days whose quiz students can't yet read in Malayalam, and one button that translates them and approves
 * what the translation check did not flag.
 */
export function MalayalamBacklog({ programmeId, days }: { programmeId: string; days: number[] }) {
  const router = useRouter()
  const [doing, setDoing] = useState<string | null>(null)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  async function run() {
    setResult(null)
    const url = `/api/smart-topics/programmes/${programmeId}/question-language`
    const toCheck: string[] = []
    try {
      for (const [i, day] of days.entries()) {
        setDoing(`Day ${day} · ${i + 1}/${days.length}`)
        const scope = { kind: 'day', ref: day }
        let more = true
        while (more) {
          const out = await post<{ translated: number; remaining: number }>(url, { ...scope, action: 'prepare' })
          more = out.translated > 0 && out.remaining > 0
        }
        const { left } = await post<{ left: number }>(url, { ...scope, action: 'approve-all' })
        if (left > 0) toCheck.push(`Day ${day}: ${left}`)
      }
      setResult(toCheck.length ? { ok: false, text: `To check by hand (open the day and save it): ${toCheck.join(', ')}` } : { ok: true, text: 'Malayalam added. Students can switch now.' })
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : 'That did not work. Try again.' })
    } finally {
      setDoing(null)
      router.refresh()
    }
  }

  if (days.length === 0 && !result) return null
  return (
    <div className="space-y-2 rounded-3xl bg-surface p-4 shadow-soft">
      {days.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 text-sm font-bold">
            {days.length} {days.length === 1 ? 'day has' : 'days have'} no Malayalam quiz
            <span className="block text-xs font-semibold text-fg-2">Day {days.join(', ')}</span>
          </p>
          <button type="button" onClick={run} disabled={doing !== null} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-night px-4 text-xs font-bold text-on-night disabled:opacity-60">
            {doing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Languages className="size-3.5" aria-hidden />}
            {doing ?? 'Add and approve Malayalam'}
          </button>
        </div>
      )}
      {result && (
        <p role={result.ok ? 'status' : 'alert'} className={result.ok ? 'text-sm font-semibold text-emerald-700' : 'text-sm font-semibold text-red-600'}>
          {result.text}
        </p>
      )}
    </div>
  )
}
