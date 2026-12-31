'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Pencil } from 'lucide-react'
import { Err, call, dark, field, label, soft } from '@/components/advanced-topics/shared'
import { cn } from '@/lib/utils'

/** 16px on phones: they zoom the page into anything smaller. */
const input = cn(field, 'max-sm:text-base')

export interface EditedQuestion {
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

export const editIconBtn = 'flex size-9 shrink-0 items-center justify-center rounded-full text-[#1b3380] transition hover:bg-muted disabled:opacity-40'

/** One question in a window over the page: its words, its choices, the right one and the explanation. */
export function QuestionDialog({ question, onSave, onClose }: { question: EditedQuestion; /** Throw an Error to show its message and stay open. */ onSave: (q: EditedQuestion) => Promise<void> | void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [q, setQ] = useState({ ...question, options: [...question.options, '', '', '', ''].slice(0, Math.max(4, question.options.length)), explanation: question.explanation ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const d = ref.current
    d?.showModal()
    // Not straight into the text box: on a phone that opens the keyboard and zooms the page.
    d?.focus()
    return () => d?.close()
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const options = q.options.map((o) => o.trim())
      if (q.correctIndex < 0) throw new Error('Mark the right option.')
      if (!options[q.correctIndex]) throw new Error('The option marked right is empty.')
      // Empty options go, so the right one is counted among those left.
      await onSave({ text: q.text.trim(), options: options.filter(Boolean), correctIndex: options.slice(0, q.correctIndex).filter(Boolean).length, explanation: q.explanation.trim() || null })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save it')
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label="Edit question"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto rounded-3xl bg-surface p-4 text-left outline-none text-fg shadow-soft backdrop:bg-[#0a1a3f]/50 sm:p-5"
    >
      <form onSubmit={submit} className="space-y-3">
        <h2 className="text-lg font-extrabold">Edit question</h2>
        <label className={label}>
          Question
          <textarea required rows={3} value={q.text} onChange={(e) => setQ({ ...q, text: e.target.value })} className={cn(input, 'h-auto py-2')} />
        </label>
        <p className="text-xs font-bold text-muted-foreground">Options (mark the right one)</p>
        <div className="grid gap-2">
          {q.options.map((o, i) => (
            <span key={i} className="flex items-center gap-2">
              <input type="radio" className="size-5 shrink-0" name="right-option" checked={q.correctIndex === i} onChange={() => setQ({ ...q, correctIndex: i })} aria-label={`Option ${'ABCDEF'[i]} is correct`} />
              <input required={i < question.options.length} value={o} onChange={(e) => setQ({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} aria-label={`Option ${'ABCDEF'[i]}`} className={input} />
            </span>
          ))}
        </div>
        <label className={label}>
          Explanation (optional)
          <textarea rows={2} value={q.explanation} onChange={(e) => setQ({ ...q, explanation: e.target.value })} className={cn(input, 'h-auto py-2')} />
        </label>
        <Err error={error} />
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className={cn(dark, 'flex-1')}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Save question
          </button>
          <button type="button" disabled={busy} onClick={onClose} className={soft}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  )
}

/** The pencil beside a saved question's bin. `endpoint` is the exam's questions route. */
export function EditQuestionButton({ question, endpoint }: { question: EditedQuestion & { id: string }; endpoint: string }) {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={editIconBtn} aria-label="Edit question">
        <Pencil className="size-4" aria-hidden />
      </button>
      {open && (
        <QuestionDialog
          question={{ text: question.text, options: question.options, correctIndex: question.correctIndex, explanation: question.explanation }}
          onClose={() => setOpen(false)}
          onSave={async (q) => {
            await call(`${endpoint}/${question.id}`, 'PATCH', q)
            router.refresh()
          }}
        />
      )}
    </>
  )
}
