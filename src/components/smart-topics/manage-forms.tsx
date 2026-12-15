'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { Combobox } from '@/components/ui/combobox'
import { DatePicker } from '@/components/ui/date-picker'

const field = 'w-full rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 py-2.5 text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30'
const LETTERS = ['A', 'B', 'C', 'D']

async function send(url: string, method: string, body: unknown): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) return { ok: false, error: (data as { error?: string }).error ?? 'Something went wrong' }
  return { ok: true, data }
}

function Feedback({ error, saved }: { error: string | null; saved?: boolean }) {
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>
  if (saved) return <p role="status" className="text-sm font-medium text-[#2757b8]">Saved</p>
  return null
}

export function CreateProgrammeForm({ bare = false }: { bare?: boolean }) {
  const [title, setTitle] = useState('')
  const [targetExam, setTargetExam] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const r = await send('/api/smart-topics/programmes', 'POST', { title, targetExam })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    router.push(`/smart-topics/${(r.data as { id: string }).id}/configure?tab=notes`)
  }

  return (
    <form onSubmit={submit} className={cn('space-y-3', !bare && 'sticker tape p-5')}>
      {!bare && (
        <h2 className="text-lg font-bold tracking-tight">
          New <span className="serif-i">programme</span>
        </h2>
      )}
      <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Name, e.g. LDC 2026 Mentorship" aria-label="Programme name" />
      <input className={field} value={targetExam} onChange={(e) => setTargetExam(e.target.value)} placeholder="Target PSC exam (optional)" aria-label="Target exam" />
      <Feedback error={error} />
      <button type="submit" disabled={busy || !title.trim()} className={cn('pill-btn pill-btn-yellow disabled:opacity-60', bare && 'w-full')}>
        {busy ? 'Creating…' : 'Create programme'}
      </button>
    </form>
  )
}

export function PublishToggle({ programmeId, published }: { programmeId: string; published: boolean }) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  async function toggle() {
    setBusy(true)
    await send(`/api/smart-topics/programmes/${programmeId}`, 'PATCH', { published: !published })
    setBusy(false)
    router.refresh()
  }
  return (
    <button type="button" onClick={toggle} disabled={busy} className={cn('pill-btn disabled:opacity-60', !published && 'pill-btn-yellow')}>
      {published ? 'Unpublish' : 'Publish'}
    </button>
  )
}

export function EnrolForm({ programmeId, people }: { programmeId: string; people: { email: string; name: string | null }[] }) {
  const [email, setEmail] = useState('')
  const [joinedOn, setJoinedOn] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const r = await send(`/api/smart-topics/programmes/${programmeId}/enrol`, 'POST', { email, joinedOn })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setEmail('')
    setJoinedOn('')
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Combobox
          type="email"
          ariaLabel="Student"
          value={email}
          onChange={setEmail}
          placeholder="Pick or type an email"
          allowCustom
          emptyText="Everyone added is already in this programme"
          options={people.map((p) => ({ value: p.email, label: p.name || p.email, hint: p.name ? p.email : undefined }))}
        />
        <DatePicker ariaLabel="Joining date" value={joinedOn} onChange={setJoinedOn} placeholder="Joined on (today if blank)" />
      </div>
      <p className="text-xs text-muted-foreground">Day 1 starts the day after they join. Not listed? Add them under Admin → People first.</p>
      <Feedback error={error} />
      <button type="submit" disabled={busy || !email.trim()} className="pill-btn disabled:opacity-60">
        {busy ? 'Adding…' : 'Add student'}
      </button>
    </form>
  )
}

export function DayForm({
  programmeId,
  dayNumber,
  initial,
}: {
  programmeId: string
  dayNumber: number
  initial: { title: string; titleMl: string; notes: string; keyFacts: string }
}) {
  const [v, setV] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    const r = await send(`/api/smart-topics/programmes/${programmeId}/days`, 'PUT', { dayNumber, ...v })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setSaved(true)
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <input className={field} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="Topic (English)" aria-label="Topic" />
      <div>
        <label htmlFor="key-facts" className="mb-1 block text-sm font-semibold">
          Key facts <span className="font-normal text-muted-foreground">(one per line, 5–7 is ideal; the AI fills these in once its key is set)</span>
        </label>
        <textarea id="key-facts" className={cn(field, 'ml min-h-32')} value={v.keyFacts} onChange={(e) => setV({ ...v, keyFacts: e.target.value })} placeholder={'Sree Narayana Guru founded the SNDP Yogam in 1903\nVaikom Satyagraha began in 1924'} />
      </div>
      <details className="sticker-flat group p-4">
        <summary className="cursor-pointer text-sm font-bold">More <span className="font-normal text-muted-foreground">(Malayalam title, typed notes)</span></summary>
        <div className="mt-3 space-y-3">
  <input className={cn(field, 'ml')} value={v.titleMl} onChange={(e) => setV({ ...v, titleMl: e.target.value })} placeholder="വിഷയം (Malayalam, optional)" aria-label="Malayalam topic" />
  <textarea className={cn(field, 'ml min-h-32')} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} placeholder="Extra typed notes (optional). Use **bold** for emphasis, - for bullet lists." aria-label="Typed notes" />
        </div>
      </details>
      <Feedback error={error} saved={saved} />
      <button type="submit" disabled={busy || !v.title.trim()} className="pill-btn pill-btn-yellow disabled:opacity-60">
        {busy ? 'Saving…' : 'Save day'}
      </button>
    </form>
  )
}

/** Adds a multiple-choice question: to an exam (`examId`) or to a day's quick check (`url`). */
export function QuestionForm({ examId, url, explainHint }: { examId?: string; url?: string; explainHint?: string }) {
  const [text, setText] = useState('')
  const [options, setOptions] = useState(['', '', '', ''])
  const [correct, setCorrect] = useState(0)
  const [explanation, setExplanation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    // The ticked choice is an index into the NON-blank choices.
    const kept = options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o)
    setBusy(true)
    const r = await send(url ?? `/api/smart-topics/exams/${examId}/questions`, 'POST', {
      text,
      options: kept.map((x) => x.o),
      correctIndex: kept.findIndex((x) => x.i === correct),
      explanation,
    })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setText('')
    setOptions(['', '', '', ''])
    setCorrect(0)
    setExplanation('')
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="sticker-flat space-y-2.5 p-4">
      <p className="text-sm font-semibold">Add a question</p>
      <textarea className={cn(field, 'ml')} rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Question" aria-label="Question" />
      {options.map((o, i) => (
        <div key={i} className="flex items-center gap-2">
          <input type="radio" name="correct" checked={correct === i} onChange={() => setCorrect(i)} aria-label={`Choice ${LETTERS[i]} is correct`} className="size-4 shrink-0 accent-[#14153b]" />
          <input className={cn(field, 'ml')} value={o} onChange={(e) => setOptions((all) => all.map((v, j) => (j === i ? e.target.value : v)))} placeholder={`Choice ${LETTERS[i]}`} aria-label={`Choice ${LETTERS[i]}`} />
        </div>
      ))}
      <p className="text-xs text-muted-foreground">Tick the circle beside the correct choice.</p>
      <input className={cn(field, 'ml')} value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder={explainHint ?? "Why it's right (shown to students after the exam)"} aria-label="Explanation" />
      <Feedback error={error} />
      <button type="submit" disabled={busy || !text.trim()} className="pill-btn disabled:opacity-60">
        {busy ? 'Adding…' : 'Add question'}
      </button>
    </form>
  )
}

/** Removes one quick-check question (asks first, so a stray tap never deletes). */
export function DeleteQuestionButton({ programmeId, questionId }: { programmeId: string; questionId: string }) {
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  async function remove() {
    setBusy(true)
    await send(`/api/smart-topics/programmes/${programmeId}/questions/${questionId}`, 'DELETE', undefined)
    setBusy(false)
    router.refresh()
  }
  if (!armed) {
    return (
      <button type="button" onClick={() => setArmed(true)} className="text-xs font-semibold text-muted-foreground hover:text-red-700">
        Remove
      </button>
    )
  }
  return (
    <span className="flex items-center gap-2 text-xs">
      <button type="button" onClick={remove} disabled={busy} className="rounded-full bg-red-700 px-3 py-1 font-semibold text-white disabled:opacity-50">
        {busy ? '…' : 'Yes, remove'}
      </button>
      <button type="button" onClick={() => setArmed(false)} className="font-semibold text-muted-foreground">
        Keep
      </button>
    </span>
  )
}
