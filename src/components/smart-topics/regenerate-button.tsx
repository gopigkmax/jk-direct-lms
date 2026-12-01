'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Sparkles } from 'lucide-react'

/** Ask the AI to (re)read the day's handwritten notes into key facts and a quick check. */
export function RegenerateButton({ programmeId, dayNumber, hasContent }: { programmeId: string; dayNumber: number; hasContent: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function run() {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/smart-topics/programmes/${programmeId}/days/${dayNumber}/generate`, { method: 'POST' })
    setBusy(false)
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      return setError(res.status === 503 ? 'AI is not set up yet.' : (body.error ?? 'Something went wrong'))
    }
    router.refresh()
  }

  return (
    <div>
      <button type="button" onClick={run} disabled={busy} className="pill-btn pill-btn-yellow disabled:opacity-60">
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
        {busy ? 'Reading the notes… (about a minute)' : hasContent ? 'Re-read the notes with AI' : 'Read the notes with AI'}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
