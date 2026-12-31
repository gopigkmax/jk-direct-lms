'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DatePicker } from '@/components/ui/date-picker'

const field = 'h-11 w-full min-w-0 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30'
const label = 'block text-xs font-semibold text-muted-foreground'
const ghostBtn = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-semibold hover:bg-muted disabled:opacity-60'

/** POST/PATCH/DELETE some JSON, refresh the page on success, hand back the error text on failure. */
function useSend() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function send(method: string, url: string, body?: unknown): Promise<boolean> {
    setBusy(true)
    setError(null)
    const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
    setBusy(false)
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { error?: string }
      setError(b.error ?? 'Something went wrong')
      return false
    }
    router.refresh()
    return true
  }
  return { busy, error, send }
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-sm text-red-600">
      {error}
    </p>
  ) : null
}

export function TaskSettingsForm({
  taskId,
  isExam,
  initial,
}: {
  taskId: string
  isExam: boolean
  initial: { note: string | null; opensOn: string; dueOn: string; target: number | null; durationMinutes: number | null }
}) {
  const [v, setV] = useState({ note: initial.note ?? '', opensOn: initial.opensOn, dueOn: initial.dueOn, target: initial.target?.toString() ?? '', durationMinutes: initial.durationMinutes?.toString() ?? '' })
  const [saved, setSaved] = useState(false)
  const { busy, error, send } = useSend()
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setSaved(false)
    setV((x) => ({ ...x, [k]: e.target.value }))
  }
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault()
        // An exam opens when its paper is uploaded; without one, on its closing day.
        const body = isExam ? { ...v, opensOn: v.dueOn } : v
        if (await send('PATCH', `/api/tasks/${taskId}`, body)) setSaved(true)
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {!isExam && (
          <label className="space-y-1">
            <span className={label}>Opens</span>
            <DatePicker ariaLabel="Opens" value={v.opensOn} onChange={(d) => (setSaved(false), setV((x) => ({ ...x, opensOn: d })))} />
          </label>
        )}
        <label className="space-y-1">
          <span className={label}>{isExam ? 'Closes' : 'Due'}</span>
          <DatePicker ariaLabel={isExam ? 'Closes' : 'Due'} value={v.dueOn} onChange={(d) => (setSaved(false), setV((x) => ({ ...x, dueOn: d })))} />
        </label>
        {isExam ? (
          <label className="space-y-1">
            <span className={label}>Minutes</span>
            <input type="number" min={1} max={300} required value={v.durationMinutes} onChange={set('durationMinutes')} className={field} />
          </label>
        ) : (
          <label className="space-y-1">
            <span className={label}>Questions</span>
            <input type="number" min={1} max={500} value={v.target} onChange={set('target')} placeholder="Any" className={field} />
          </label>
        )}
      </div>
      <label className="block space-y-1">
        <span className={label}>{isExam ? 'Portions covered' : 'What to write (students see this first)'}</span>
        <textarea
          value={v.note}
          onChange={set('note')}
          rows={3}
          maxLength={2000}
          placeholder={isExam ? undefined : 'e.g. 50 questions on this week’s Kerala news, with answers. Left empty, students see the standard brief.'}
          className={cn(field, 'h-auto py-2')}
        />
      </label>
      <ErrorLine error={error} />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="pill-btn disabled:opacity-60">
          Save
        </button>
        {saved && <span className="text-sm font-semibold text-emerald-700">Saved</span>}
      </div>
    </form>
  )
}

export function ReviewForm({ taskId, appUserId, current }: { taskId: string; appUserId: string; current: { status: 'checked' | 'redo'; remark: string | null } | null }) {
  const [remark, setRemark] = useState(current?.remark ?? '')
  const { busy, error, send } = useSend()
  return (
    // Pinned at the bottom while the pages scroll, so it stays slim: a one-line remark, then the two buttons.
    <div className="space-y-2.5 sm:space-y-3">
      <label className="block">
        <span className="sr-only">Remark (optional)</span>
        <input value={remark} onChange={(e) => setRemark(e.target.value)} maxLength={500} className={field} placeholder="Remark (optional)" />
      </label>
      <ErrorLine error={error} />
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => send('POST', `/api/tasks/${taskId}/review`, { appUserId, status: 'checked', remark })}
          className={cn('inline-flex h-11 items-center justify-center gap-1.5 rounded-full text-sm font-semibold disabled:opacity-60', current?.status === 'checked' ? 'bg-emerald-600 text-white' : 'bg-night text-on-night')}
        >
          <Check className="size-4" aria-hidden /> {current?.status === 'checked' ? 'Checked' : 'Mark checked'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => send('POST', `/api/tasks/${taskId}/review`, { appUserId, status: 'redo', remark })}
          className={cn(ghostBtn, 'h-11', current?.status === 'redo' && 'border-red-300 bg-red-50 text-red-700')}
        >
          <RotateCcw className="size-4" aria-hidden /> {current?.status === 'redo' ? 'Redo asked' : 'Ask to redo'}
        </button>
      </div>
    </div>
  )
}

/** Add a multiple-choice question. Posts to the task's questions, or to `endpoint` (a subject quiz). */
export function QuestionForm({ taskId, endpoint }: { taskId?: string; endpoint?: string }) {
  const empty = { text: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' }
  const [q, setQ] = useState(empty)
  const { busy, error, send } = useSend()
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault()
        if (await send('POST', endpoint ?? `/api/tasks/${taskId}/questions`, q)) setQ(empty)
      }}
    >
      <label className="block space-y-1">
        <span className={label}>Question</span>
        <textarea required value={q.text} onChange={(e) => setQ({ ...q, text: e.target.value })} rows={2} className={cn(field, 'h-auto py-2')} />
      </label>
      <fieldset className="space-y-2">
        <legend className={label}>Choices · tick the right one</legend>
        {q.options.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="radio" name="correct" checked={q.correctIndex === i} onChange={() => setQ({ ...q, correctIndex: i })} className="size-5 accent-[#1e3a8a]" aria-label={`Choice ${i + 1} is correct`} />
            <input value={o} onChange={(e) => setQ({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} placeholder={`Choice ${String.fromCharCode(65 + i)}`} className={field} />
          </div>
        ))}
      </fieldset>
      <label className="block space-y-1">
        <span className={label}>Explanation (optional)</span>
        <input value={q.explanation} onChange={(e) => setQ({ ...q, explanation: e.target.value })} className={field} />
      </label>
      <ErrorLine error={error} />
      <button type="submit" disabled={busy} className="pill-btn disabled:opacity-60">
        <Plus className="size-4" aria-hidden /> Add question
      </button>
    </form>
  )
}

export function DeleteQuestionButton({ taskId, questionId, endpoint }: { taskId?: string; questionId: string; endpoint?: string }) {
  const { busy, send } = useSend()
  return (
    <button type="button" disabled={busy} onClick={() => send('DELETE', `${endpoint ?? `/api/tasks/${taskId}/questions`}/${questionId}`)} className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted" aria-label="Delete question">
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
    </button>
  )
}
