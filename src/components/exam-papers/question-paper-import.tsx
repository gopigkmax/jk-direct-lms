'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileUp, Loader2 } from 'lucide-react'
import { ConnectionLostError, readKeptAlive } from '@/lib/keep-alive'

/**
 * Director: upload a question paper (PDF or photos of an MCQ paper) and the AI copies its questions into
 * this exam. `endpoint` is the exam's question-paper route; `${endpoint}/presign` signs the upload.
 * Students then sit the questions in the app's exam screen.
 */
export function QuestionPaperImport({ endpoint, disabled, disabledReason }: { endpoint: string; disabled?: boolean; disabledReason?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<'idle' | 'uploading' | 'reading'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const router = useRouter()

  function fail(status: number, body: { error?: string }): never {
    throw new Error(status === 503 ? 'Uploads or AI reading are not set up yet.' : (body.error ?? 'That did not work. Try again.'))
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setMessage(null)
    setStep('uploading')
    try {
      const meta = { filename: file.name, contentType: file.type }
      const lost = () => {
        throw new Error('The upload did not go through. Check the internet connection and try again.')
      }
      const presign = await fetch(`${endpoint}/presign`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...meta, bytes: file.size }) }).catch(lost)
      if (!presign.ok) fail(presign.status, await presign.json().catch(() => ({})))
      const signed = (await presign.json()) as { url: string; key: string; requiredHeaders: Record<string, string> }
      const put = await fetch(signed.url, { method: 'PUT', headers: signed.requiredHeaders, body: file }).catch(lost)
      if (!put.ok) throw new Error('The upload did not go through. Try again.')
      setStep('reading')
      const read = await readKeptAlive<{ added: number; skipped: number }>(
        fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...meta, key: signed.key }) }),
      )
      if (!read.ok) fail(read.status, read.body)
      const out = read.body
      setMessage(`${out.added} ${out.added === 1 ? 'question' : 'questions'} added${out.skipped ? ` · ${out.skipped} skipped (no sure answer, not MCQ, or already in)` : ''}. Check them below.`)
      router.refresh()
    } catch (err) {
      if (err instanceof ConnectionLostError) setError('The connection was lost, but the paper may still be being read. Wait a few minutes and refresh this page before uploading it again.')
      else setError(err instanceof Error ? err.message : 'That did not work. Try again.')
    } finally {
      setStep('idle')
    }
  }

  const busy = step !== 'idle'
  return (
    <div className="rounded-xl border border-dashed border-border p-4">
      <p className="text-sm font-bold">Upload a question paper</p>
      <p className="mt-0.5 text-xs text-muted-foreground">A PDF or photo of an MCQ paper (4 options each). The questions are read out and added to this exam; check them before students sit it.</p>
      <input ref={input} type="file" accept="image/*,application/pdf" onChange={onPick} className="sr-only" aria-label="Question paper" />
      <button
        type="button"
        disabled={busy || disabled}
        onClick={() => input.current?.click()}
        className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-night px-4 text-sm font-bold text-on-night transition hover:opacity-90 disabled:opacity-60"
      >
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}
        {step === 'uploading' ? 'Uploading…' : step === 'reading' ? 'Reading the questions…' : 'Choose paper'}
      </button>
      {disabled && disabledReason && <p className="mt-2 text-xs text-muted-foreground">{disabledReason}</p>}
      {message && (
        <p role="status" className="mt-2 text-sm font-semibold text-emerald-700">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
