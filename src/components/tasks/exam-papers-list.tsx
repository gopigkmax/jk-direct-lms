'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, ListChecks, Loader2, Trash2 } from 'lucide-react'

export interface ExamPaperItem {
  /** The paper's id, or LOOSE_QUESTIONS for questions from no listed paper. */
  id: string
  name: string
  questions: number
  loose: boolean
}

const count = (n: number) => `${n} ${n === 1 ? 'question' : 'questions'}`

/** Director: the papers uploaded to a weekly exam, each deletable together with the questions read from it. */
export function ExamPapersList({ taskId, papers }: { taskId: string; papers: ExamPaperItem[] }) {
  if (papers.length === 0) return null
  return (
    <ul aria-label="Uploaded papers" className="mb-4 space-y-2">
      {papers.map((p) => (
        <PaperItem key={p.id} taskId={taskId} paper={p} />
      ))}
    </ul>
  )
}

function PaperItem({ taskId, paper }: { taskId: string; paper: ExamPaperItem }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const Icon = paper.loose ? ListChecks : FileText

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/tasks/${taskId}/question-paper/${paper.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        setError(body.error ?? 'Could not delete it. Try again.')
        return
      }
      setAsking(false)
      router.refresh()
    } catch {
      setError('Could not delete it. Check the internet connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="rounded-xl bg-[#f4f6fb] p-3 ring-1 ring-[#e3e8f3]">
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1b3380]/10 text-[#1b3380]">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold" title={paper.name}>
            {paper.name}
          </span>
          <span className="block text-xs text-muted-foreground">{count(paper.questions)}</span>
        </span>
        {!asking && (
          <button type="button" onClick={() => setAsking(true)} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-red-700 hover:bg-red-50" aria-label={`Delete ${paper.name}`}>
            <Trash2 className="size-4" aria-hidden /> Delete
          </button>
        )}
      </div>
      {asking && (
        <div role="group" aria-label="Confirm delete" className="mt-3 border-t border-[#e3e8f3] pt-3">
          <p className="text-sm">
            {paper.loose ? `Delete these ${count(paper.questions)}? This includes any you added by hand.` : `Delete this paper and its ${count(paper.questions)}?`} This cannot be undone.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={remove} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />} Delete
            </button>
            <button type="button" disabled={busy} onClick={() => setAsking(false)} className="inline-flex h-10 items-center rounded-full border border-border bg-surface px-4 text-sm font-semibold hover:bg-muted disabled:opacity-60">
              Keep
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
    </li>
  )
}
