'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Upload } from 'lucide-react'
import { ACCEPT_PAGES } from '@/modules/storage/domain/content-type'
import { lost, sendFile } from '@/modules/storage/client/upload'

/**
 * Pick a photo or PDF, send it straight to the bucket, then attach it to the day.
 * The teacher passes `as="teacher"` + `programmeId`; a student passes `as="student"`.
 */
export function FileUploader({
  as,
  programmeId,
  dayNumber,
  label,
}: {
  as: 'teacher' | 'student'
  programmeId?: string
  dayNumber: number
  label: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const router = useRouter()

  async function fail(res: Response): Promise<never> {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(res.status === 503 ? 'File uploads are not set up yet. Please tell your coordinator.' : (body.error ?? 'Upload failed'))
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setMessage(null)
    setBusy(true)
    try {
      const owner = { as, programmeId, dayNumber }
      const sent = await sendFile('/api/smart-topics/files/presign', file, owner)
      const done = await fetch('/api/smart-topics/files', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...owner, ...sent }),
      }).catch(lost)
      if (!done.ok) await fail(done)
      if (as === 'student') setMessage('Notes uploaded. +5 points (first upload each day).')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <input ref={input} type="file" accept={ACCEPT_PAGES} onChange={onPick} className="sr-only" aria-label={label} />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="pill-btn disabled:opacity-60">
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
        {busy ? 'Uploading…' : label}
      </button>
      {message && <p role="status" className="mt-2 text-sm font-semibold text-[#2757b8]">{message}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
