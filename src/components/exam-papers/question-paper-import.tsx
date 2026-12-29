'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileUp, Loader2 } from 'lucide-react'
import { DraftQuestions, useKept, type DraftQuestion } from '@/components/exam-papers/draft-questions'
import { call } from '@/components/advanced-topics/shared'
import type { LeftOut } from '@/modules/exam-papers/domain/paper-reading'
import { ConnectionLostError, readKeptAlive } from '@/lib/keep-alive'

const REASON: Record<LeftOut['reason'], string> = {
  no_answer: 'no sure answer found',
  incomplete: 'the four choices could not be read',
  repeat: 'the same question is already in this paper',
  in_exam: 'already in this exam',
  no_room: 'this exam is full',
  not_read: 'could not be read',
}

/**
 * Director: upload a question paper (PDF or photos of an MCQ paper) and the AI copies its questions out.
 * They wait on screen, to correct or take out, until Save puts them into the exam. `endpoint` is the exam's question-paper route; `${endpoint}/presign` signs the upload.
 * Students then sit the questions in the app's exam screen.
 */
export function QuestionPaperImport({ endpoint, disabled, disabledReason }: { endpoint: string; disabled?: boolean; disabledReason?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<'idle' | 'uploading' | 'reading'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [leftOut, setLeftOut] = useState<LeftOut[]>([])
  const [draft, setDraft] = useKept<{ key: string; filename: string; questions: DraftQuestion[] }>(`paper-draft:${endpoint}`)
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
    setLeftOut([])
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
      const read = await readKeptAlive<{ questions: DraftQuestion[]; skipped: number; leftOut: LeftOut[] }>(
        fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...meta, key: signed.key }) }),
      )
      if (!read.ok) fail(read.status, read.body)
      const out = read.body
      const known = out.leftOut.filter((q) => q.reason === 'in_exam').length
      setLeftOut(out.leftOut.filter((q) => q.reason !== 'in_exam'))
      if (out.questions.length > 0) setDraft({ key: signed.key, filename: file.name, questions: out.questions })
      else setMessage(known ? 'Every question on this paper is already in this exam.' : 'No questions could be added from this paper.')
    } catch (err) {
      if (err instanceof ConnectionLostError) setError('The connection was lost while the paper was being read. Nothing was saved. Upload it again.')
      else setError(err instanceof Error ? err.message : 'That did not work. Try again.')
    } finally {
      setStep('idle')
    }
  }

  async function save() {
    if (!draft) return
    const out = (await call(endpoint, 'PUT', draft)) as { added: number; leftOut: LeftOut[] }
    setDraft(null)
    // What the reading left out stays listed: those are the ones to add by hand.
    setLeftOut((before) => [...before, ...out.leftOut])
    setMessage(`${out.added} ${out.added === 1 ? 'question' : 'questions'} saved.`)
    router.refresh()
  }

  const busy = step !== 'idle'
  return (
    <div className="space-y-3">
      {draft && (
        <DraftQuestions name={draft.filename} questions={draft.questions} onChange={(questions) => setDraft({ ...draft, questions })} onSave={save} onDiscard={() => { setDraft(null); setLeftOut([]) }} />
      )}
      <div className="rounded-xl border border-dashed border-border p-4">
        <p className="text-sm font-bold">Upload a question paper</p>
        <p className="mt-0.5 text-xs text-muted-foreground">A PDF or photo of an MCQ paper (4 options each). The questions are read out for you to check and save.</p>
        <input ref={input} type="file" accept="image/*,application/pdf" onChange={onPick} className="sr-only" aria-label="Question paper" />
        <button
          type="button"
          disabled={busy || disabled || !!draft}
          onClick={() => input.current?.click()}
          className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-night px-4 text-sm font-bold text-on-night transition hover:opacity-90 disabled:opacity-60"
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}
          {step === 'uploading' ? 'Uploading…' : step === 'reading' ? 'Reading the questions…' : 'Choose paper'}
        </button>
        {draft && <p className="mt-2 text-xs font-semibold text-muted-foreground">Save or discard the questions above before the next paper.</p>}
        {disabled && disabledReason && <p className="mt-2 text-xs text-muted-foreground">{disabledReason}</p>}
        {message && (
          <p role="status" className="mt-2 text-sm font-semibold text-emerald-700">
            {message}
          </p>
        )}
        {leftOut.length > 0 && (
          <div role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
            <p className="font-bold">
              {leftOut.length} {leftOut.length === 1 ? 'question was' : 'questions were'} not added
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {leftOut.map((q, i) => (
                <li key={i} className="break-words">
                  <span className="font-semibold">{q.number ? `Question ${q.number}` : 'A question'}</span>: {REASON[q.reason]}
                  {q.text && <span className="block truncate text-xs opacity-80">{q.text}</span>}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs">Add {leftOut.length === 1 ? 'it' : 'them'} by hand if needed.</p>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
