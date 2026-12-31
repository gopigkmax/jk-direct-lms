'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Camera, Loader2, Upload } from 'lucide-react'
import { ACCEPT_PAGES } from '@/modules/storage/domain/content-type'
import { lost, sendEach, sendFile } from '@/modules/storage/client/upload'

/**
 * Hand in pages: pick one or more photos (or a PDF), each goes straight to the bucket and is
 * then attached to the student's paper. On a phone, the picker offers the camera too.
 */
export function TaskUploader({ taskId, label = 'Upload pages', buttonClassName, iconOnly = false }: { taskId: string; label?: string; buttonClassName?: string; /** A round icon button (the label becomes its tooltip). */ iconOnly?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Sent, and the page is being read again: still busy, so nobody sees "nothing uploaded" and sends it twice. */
  const [showing, startShowing] = useTransition()
  const router = useRouter()

  async function fail(res: Response): Promise<never> {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(res.status === 503 ? 'Uploads are not set up yet. Please tell your teacher.' : (body.error ?? 'Upload failed'))
  }

  async function uploadOne(file: File) {
    const sent = await sendFile(`/api/tasks/${taskId}/files/presign`, file)
    const done = await fetch(`/api/tasks/${taskId}/files`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(sent),
    }).catch(lost)
    if (!done.ok) await fail(done)
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (files.length === 0) return
    setError(null)
    setProgress({ done: 0, total: files.length })
    setError(await sendEach(files, uploadOne, (done) => setProgress({ done, total: files.length })))
    setProgress(null)
    startShowing(() => router.refresh())
  }

  const busy = progress !== null || showing
  return (
    <div className={iconOnly ? "relative" : undefined}>
      <input ref={input} type="file" multiple accept={ACCEPT_PAGES} onChange={onPick} className="sr-only" aria-label={label} />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        aria-label={iconOnly ? label : undefined}
        title={iconOnly ? label : undefined}
        className={buttonClassName ?? 'pill-btn h-11 w-full justify-center disabled:opacity-60 sm:w-auto'}
      >
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : iconOnly || label.startsWith('Upload') ? <Upload className="size-4" aria-hidden /> : <Camera className="size-4" aria-hidden />}
        {iconOnly ? null : progress ? `${Math.min(progress.done + 1, progress.total)} of ${progress.total}…` : showing ? 'Saving…' : label}
      </button>
      {error && (
        <p role="alert" className={iconOnly ? 'absolute top-full right-0 z-10 mt-1 w-56 rounded-lg bg-surface p-2 text-xs text-red-600 shadow-lg ring-1 ring-border' : 'mt-2 text-sm text-red-600'}>
          {error}
        </p>
      )}
    </div>
  )
}
