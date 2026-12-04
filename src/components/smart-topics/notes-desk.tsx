'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Eye, FileText, Image as ImageIcon, Loader2, Minus, Pencil, Plus, RotateCw, Sparkles, Trash2, UploadCloud, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { LocalTime } from '@/components/local-time'
import { BLANK, blankToWords, canHideWord, moveBlank, resizeBlank, splitAtBlank, wordsToBlank, type BlankWords } from '@/modules/mentorship/domain/blank-answer'
import { KEY_FACTS_PER_DAY, QUESTIONS_PER_DAY } from '@/modules/mentorship/domain/day-content'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'

export interface DeskFile {
  id: string
  filename: string
  pageCount: number
  bytes: number
  contentType: string
}

export interface DeskQuestion {
  text: string
  answer: string
  acceptedAnswers: string[]
  explanation: string | null
}

interface Upload {
  key: number
  name: string
  state: 'waiting' | 'uploading' | 'done' | 'failed'
  note?: string
}

const NOT_SET_UP = 'not-set-up'
const mb = (b: number) => (b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`)
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

async function postJson(url: string, body: unknown, method = 'POST'): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (res.ok) return { ok: true, data }
  return { ok: false, error: res.status === 503 ? NOT_SET_UP : String(data.error ?? 'Something went wrong') }
}

/** A window panel: a header bar with a numbered step, then its body. */
function Panel({ step, title, right, children, tone = 'plain' }: { step: number; title: string; right?: React.ReactNode; children: React.ReactNode; tone?: 'plain' | 'live' }) {
  return (
    <section className={cn('overflow-hidden rounded-2xl bg-white ring-1', tone === 'live' ? 'ring-[#5B6BC0]/50' : 'ring-[#E6E8F0]')}>
      <header className="flex items-center gap-2.5 border-b border-[#EEF0F5] bg-[#F7F8FB] px-4 py-2.5">
        <span className="st-num flex size-6 shrink-0 items-center justify-center rounded-full bg-[#14153b] text-[11px] font-black text-[#f2b705]">{step}</span>
        <h3 className="min-w-0 flex-1 truncate text-sm font-extrabold">{title}</h3>
        {right}
      </header>
      <div className="p-4">{children}</div>
    </section>
  )
}

/** The sentence with its gap shown as the answer, highlighted. */
function BlankPreview({ text, answer }: { text: string; answer: string }) {
  const { before, after } = splitAtBlank(text)
  if (!text.includes(BLANK)) return <span className="text-red-700">{text || 'Write the sentence with _____ for the gap'}</span>
  return (
    <span>
      {before}
      <span className="mx-0.5 rounded-md bg-[#5B6BC0]/12 px-1.5 py-0.5 font-bold text-[#3c4a9e] underline decoration-[#5B6BC0] decoration-2 underline-offset-4">{answer || '?'}</span>
      {after}
    </span>
  )
}

/**
 * One day of the programme, for the director: its handwritten notes (as many PDFs and photos as the topic
 * needs, added any time ahead of the day), the AI reading ALL of them into 5 key facts and 5 fill-in-the-blank
 * questions, and the draft to look over, fix and save.
 */
export function NotesDesk(props: {
  programmeId: string
  dayNumber: number
  title: string | null
  titleMl: string | null
  files: DeskFile[]
  keyFacts: string[]
  questions: DeskQuestion[]
  aiReadAt: string | null
  /** When staff last saved the day; null while the AI's draft waits to be checked and saved. */
  savedAt: string | null
  /** Changes whenever the server's copy of the day changes (so the draft reloads). */
  version: string
  base: string
}) {
  const { programmeId, dayNumber, files } = props
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [dragging, setDragging] = useState(false)
  const [reading, setReading] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)

  // The draft, editable. Reset whenever the server's copy changes (a new AI read or a save).
  const [title, setTitle] = useState(props.title ?? '')
  const [facts, setFacts] = useState<string[]>(() => padFacts(props.keyFacts))
  const [questions, setQuestions] = useState<DeskQuestion[]>(props.questions)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  // A saved day is locked; the pencil opens it for changes until it is saved (or the change is cancelled).
  const [unlocked, setUnlocked] = useState(false)
  const [resetCount, setResetCount] = useState(0)

  // A new AI read or a save on the server: take its copy as the draft (adjusted while rendering, not in an effect).
  const [seenVersion, setSeenVersion] = useState(props.version)
  if (props.version !== seenVersion) {
    setSeenVersion(props.version)
    setTitle(props.title ?? '')
    setFacts(padFacts(props.keyFacts))
    setQuestions(props.questions)
    setDirty(false)
    setUnlocked(false)
  }

  useEffect(() => {
    if (!reading) return
    const started = Date.now()
    const id = window.setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000)
    return () => window.clearInterval(id)
  }, [reading])

  const busy = reading || uploads.some((u) => u.state === 'uploading' || u.state === 'waiting')
  const hasDraft = props.keyFacts.length > 0 || props.questions.length > 0
  const locked = !!props.savedAt && hasDraft && !unlocked

  async function readWithAi() {
    setReading(true)
    setElapsed(0)
    setMessage(null)
    const res = await postJson(`/api/smart-topics/programmes/${programmeId}/days/${dayNumber}/generate`, {})
    setReading(false)
    if (!res.ok) {
      setMessage({ tone: 'error', text: res.error === NOT_SET_UP ? 'AI is not set up yet (no Azure OpenAI or OpenAI key is configured).' : res.error })
      return
    }
    const r = res.data as { keyFacts: number; questions: number; files: number; source?: string }
    setMessage(
      r.source === 'offline'
        ? { tone: 'error', text: 'Only the topic name was set: AI is not set up yet (Azure OpenAI or an OpenAI key), so the handwriting could not be read.' }
        : { tone: 'ok', text: `Read ${r.files} ${r.files === 1 ? 'file' : 'files'}: ${r.keyFacts} key facts and ${r.questions} questions. Look them over below.` },
    )
    setDirty(false)
    router.refresh()
  }

  async function addFiles(list: FileList | File[]) {
    const picked = Array.from(list).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    if (picked.length === 0) return
    setMessage(null)
    const rows: Upload[] = picked.map((f, i) => ({ key: Date.now() + i, name: f.name, state: 'waiting' }))
    setUploads(rows)
    let ok = 0
    for (let i = 0; i < picked.length; i++) {
      const file = picked[i]
      const key = rows[i].key
      const patch = (p: Partial<Upload>) => setUploads((all) => all.map((u) => (u.key === key ? { ...u, ...p } : u)))
      patch({ state: 'uploading' })
      try {
        const meta = { as: 'teacher', programmeId, dayNumber, filename: file.name, contentType: file.type }
        const presign = await postJson('/api/smart-topics/files/presign', { ...meta, bytes: file.size })
        if (!presign.ok) throw new Error(presign.error === NOT_SET_UP ? 'File storage is not set up yet.' : presign.error)
        const { url, key: storageKey, requiredHeaders } = presign.data as { url: string; key: string; requiredHeaders: Record<string, string> }
        const put = await fetch(url, { method: 'PUT', headers: requiredHeaders, body: file })
        if (!put.ok) throw new Error('The upload did not go through.')
        const done = await postJson('/api/smart-topics/files', { ...meta, key: storageKey })
        if (!done.ok) throw new Error(done.error === NOT_SET_UP ? 'File storage is not set up yet.' : done.error)
        patch({ state: 'done' })
        ok++
      } catch (err) {
        patch({ state: 'failed', note: err instanceof Error ? err.message : 'Failed' })
      }
    }
    router.refresh()
    // Every new file changes what the day covers: read the whole day again, all files together.
    if (ok > 0) {
      setUploads((all) => all.filter((u) => u.state === 'failed'))
      await readWithAi()
    }
  }

  async function remove(file: DeskFile) {
    if (!window.confirm(`Remove “${file.filename}” from day ${dayNumber}?`)) return
    setRemoving(file.id)
    const res = await fetch(`/api/smart-topics/programmes/${programmeId}/files/${file.id}`, { method: 'DELETE' })
    setRemoving(null)
    if (!res.ok) return setMessage({ tone: 'error', text: 'Could not remove that file.' })
    const { dayCleared } = (await res.json().catch(() => ({}))) as { dayCleared?: boolean }
    setMessage({
      tone: 'ok',
      text: dayCleared
        ? 'File removed. The day is empty again: add its notes below.'
        : 'File removed. Read the notes again so the facts and questions match what is left.',
    })
    router.refresh()
  }

  async function save() {
    const written = questions.filter((q) => q.text.replace(BLANK, '').trim())
    const unpicked = questions.findIndex((q) => q.text.replace(BLANK, '').trim() && (!q.text.includes(BLANK) || !q.answer.trim()))
    if (unpicked >= 0) return setMessage({ tone: 'error', text: `Question ${unpicked + 1}: tap the word students must fill in.` })
    setSaving(true)
    setMessage(null)
    const res = await postJson(
      `/api/smart-topics/programmes/${programmeId}/days/${dayNumber}/content`,
      { title, titleMl: props.titleMl, keyFacts: facts.map((f) => f.trim()).filter(Boolean), questions: written },
      'PUT',
    )
    setSaving(false)
    if (!res.ok) return setMessage({ tone: 'error', text: res.error })
    setDirty(false)
    setMessage({ tone: 'ok', text: 'Day saved. Students see this topic, its key facts and its questions.' })
    router.refresh()
  }

  const touch = () => setDirty(true)
  const setQ = (i: number, p: Partial<DeskQuestion>) => {
    setQuestions((qs) => qs.map((q, k) => (k === i ? { ...q, ...p } : q)))
    touch()
  }
  const setFact = (i: number, value: string) => {
    setFacts((all) => all.map((x, k) => (k === i ? value : x)))
    touch()
  }
  /** Drop the changes and lock the saved day again. */
  function cancelEdit() {
    setTitle(props.title ?? '')
    setFacts(padFacts(props.keyFacts))
    setQuestions(props.questions)
    setDirty(false)
    setUnlocked(false)
    setResetCount((c) => c + 1)
    setMessage(null)
  }
  const status = hasDraft && props.savedAt ? 'ready' : hasDraft ? 'draft' : files.length ? 'notes' : 'empty'
  const rowKey = (i: number) => `${seenVersion}-${resetCount}-${i}`

  return (
    <div className="space-y-4">
      {/* The day's header */}
      <div className="flex items-center gap-3 rounded-2xl bg-[#14153b] px-4 py-3.5 text-white">
        <Link
          href={`${props.base}&day=${Math.max(1, dayNumber - 1)}`}
          scroll={false}
          aria-label="Previous day"
          className={cn('flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20', dayNumber === 1 && 'pointer-events-none opacity-30')}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-[0.16em] text-[#f2b705] uppercase">Day {dayNumber}</p>
          <p className="truncate text-lg leading-tight font-extrabold">{props.title && !/^Day \d+$/.test(props.title) ? props.title : 'No topic yet'}</p>
        </div>
        <span
          className={cn(
            'hidden shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold sm:inline',
            status === 'ready' ? 'bg-[#5B6BC0] text-white' : status === 'draft' || status === 'notes' ? 'bg-[#f2b705] text-[#14153b]' : 'bg-white/10 text-white/70',
          )}
        >
          {status === 'ready' ? (unlocked ? 'Editing' : 'Saved') : status === 'draft' ? 'Not saved' : status === 'notes' ? 'Not read yet' : 'Empty'}
        </span>
        {locked && (
          <button type="button" onClick={() => setUnlocked(true)} aria-label={`Edit day ${dayNumber}`} title="Edit this day" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20">
            <Pencil className="size-4" aria-hidden />
          </button>
        )}
        <Link
          href={`${props.base}&day=${Math.min(PROGRAMME_DAYS, dayNumber + 1)}`}
          scroll={false}
          aria-label="Next day"
          className={cn('flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20', dayNumber === PROGRAMME_DAYS && 'pointer-events-none opacity-30')}
        >
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>

      {message && (
        <p role="status" className={cn('flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold', message.tone === 'ok' ? 'bg-[#EEF0F8] text-[#3c4a9e]' : 'bg-red-50 text-red-700')}>
          {message.tone === 'ok' ? <Check className="mt-0.5 size-4 shrink-0" aria-hidden /> : <X className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span className="min-w-0 flex-1">{message.text}</span>
          <button type="button" onClick={() => setMessage(null)} aria-label="Dismiss" className="shrink-0 opacity-60 hover:opacity-100">
            <X className="size-4" aria-hidden />
          </button>
        </p>
      )}

      {/* 1 · Notes */}
      <Panel step={1} title="Handwritten notes" right={<span className="st-num text-xs font-bold text-[#5f6178]">{files.length} {files.length === 1 ? 'file' : 'files'}</span>}>
        {files.length > 0 && (
          <ul className="mb-3 space-y-2">
            {files.map((f, i) => (
              <li key={f.id} className="flex items-center gap-3 rounded-xl bg-[#F7F8FB] px-3 py-2.5">
                <span className="st-num w-4 shrink-0 text-center text-xs font-black text-[#8a8a9c]">{i + 1}</span>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#5B6BC0] ring-1 ring-[#E6E8F0]">
                  {f.contentType.startsWith('image/') ? <ImageIcon className="size-4" aria-hidden /> : <FileText className="size-4" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{f.filename}</span>
                  <span className="st-num block text-xs text-[#5f6178]">
                    {f.pageCount} {f.pageCount === 1 ? 'page' : 'pages'} · {mb(f.bytes)}
                  </span>
                </span>
                <a href={`/api/smart-topics/files/${f.id}`} target="_blank" rel="noreferrer" aria-label={`Open ${f.filename}`} className="flex size-9 shrink-0 items-center justify-center rounded-full text-[#5f6178] hover:bg-white hover:text-[#14153b]">
                  <Eye className="size-4" aria-hidden />
                </a>
                {!locked && <button type="button" onClick={() => remove(f)} disabled={busy || removing === f.id} aria-label={`Remove ${f.filename}`} className="flex size-9 shrink-0 items-center justify-center rounded-full text-[#5f6178] hover:bg-red-50 hover:text-red-600 disabled:opacity-40">
                  {removing === f.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
                </button>}
              </li>
            ))}
          </ul>
        )}

        {!locked && <>
        <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" aria-label="Add notes for this day" onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void addFiles(f) }} />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); if (!busy) void addFiles(e.dataTransfer.files) }}
          className={cn(
            'flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition disabled:opacity-60',
            dragging ? 'border-[#5B6BC0] bg-[#EEF0F8]' : 'border-[#C9D0EE] hover:border-[#5B6BC0] hover:bg-[#F7F8FB]',
          )}
        >
          <UploadCloud className="size-7 text-[#5B6BC0]" aria-hidden />
          <span className="text-sm font-extrabold">{files.length ? 'Add more notes to this day' : 'Add the notes for this day'}</span>
          <span className="text-xs text-[#5f6178]">PDFs or photos · pick several at once · drop them here</span>
        </button>
        </>}

        {uploads.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {uploads.map((u) => (
              <li key={u.key} className="flex items-center gap-2 text-sm">
                {u.state === 'done' ? <Check className="size-4 text-emerald-600" aria-hidden /> : u.state === 'failed' ? <X className="size-4 text-red-600" aria-hidden /> : <Loader2 className={cn('size-4', u.state === 'uploading' ? 'animate-spin text-[#5B6BC0]' : 'text-[#C9CDDC]')} aria-hidden />}
                <span className="min-w-0 flex-1 truncate">{u.name}</span>
                <span className={cn('shrink-0 text-xs', u.state === 'failed' ? 'text-red-600' : 'text-[#5f6178]')}>{u.state === 'failed' ? u.note : u.state === 'uploading' ? 'Uploading…' : u.state === 'waiting' ? 'Waiting' : 'Uploaded'}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* 2 · AI */}
      <Panel
        step={2}
        title="AI reads every page"
        tone={reading ? 'live' : 'plain'}
        right={props.aiReadAt && !reading ? <span className="text-xs font-semibold text-[#5f6178]">Read {new Date(props.aiReadAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span> : null}
      >
        {reading ? (
          <div className="flex items-center gap-4">
            <span className="relative flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[#14153b] text-[#f2b705]">
              <Sparkles className="size-6 animate-pulse" aria-hidden />
              <span className="absolute inset-0 animate-ping rounded-2xl ring-2 ring-[#5B6BC0]/40" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold">
                Reading all {files.length} {files.length === 1 ? 'file' : 'files'}, then checking the draft against them
              </p>
              <p className="st-num mt-0.5 text-xs text-[#5f6178]">{mmss(elapsed)} · usually 2–5 minutes · keep this page open</p>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[#EEF0F5]">
                <span className="block h-full w-1/3 animate-[st-slide_1.6s_ease-in-out_infinite] rounded-full bg-[#5B6BC0]" />
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-sm text-[#3b4057]">
              {files.length === 0
                ? 'Add the notes first.'
                : `${KEY_FACTS_PER_DAY} key facts and ${QUESTIONS_PER_DAY} fill-in-the-blank questions, from all ${files.length} ${files.length === 1 ? 'file' : 'files'}, checked twice against the notes.`}
            </p>
            <button type="button" onClick={readWithAi} disabled={busy || locked || files.length === 0} className="pill-btn pill-btn-yellow shrink-0 justify-center disabled:opacity-50">
              {hasDraft ? <RotateCw className="size-4" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
              {hasDraft ? 'Read again' : 'Read the notes'}
            </button>
          </div>
        )}
      </Panel>

      {/* 3 · Draft */}
      <Panel step={3} title="Topic, key facts and quick check" right={dirty ? <span className="rounded-full bg-[#f2b705] px-2 py-0.5 text-[11px] font-bold text-[#14153b]">Unsaved</span> : null}>
        <label className="block">
          <span className="text-xs font-bold text-[#5f6178]">Topic</span>
          <input readOnly={locked} value={title} onChange={(e) => { setTitle(e.target.value); touch() }} placeholder={`Day ${dayNumber}`} className="mt-1 h-10 w-full rounded-xl border border-[#E6E8F0] bg-white px-3 text-sm font-semibold focus:border-[#5B6BC0] focus:outline-none" />
        </label>

        <p className="mt-5 mb-2 text-xs font-bold text-[#5f6178]">Key facts · students tick each one before the quick check</p>
        <ol className="space-y-2">
          {facts.map((f, i) => (
            <FactRow key={rowKey(i)} n={i + 1} value={f} locked={locked} onChange={(v) => setFact(i, v)} />
          ))}
        </ol>

        <div className="mt-6 mb-2 flex items-end justify-between gap-2">
          <p className="text-xs font-bold text-[#5f6178]">Fill in the blanks · 3 of 5 right saves the day</p>
          <span className="st-num text-xs font-bold text-[#8a8a9c]">{questions.filter((q) => q.text.replace(BLANK, '').trim()).length} written</span>
        </div>
        <ol className="space-y-3">
          {questions.map((q, i) => (
            <QuestionRow key={rowKey(i)} n={i + 1} q={q} locked={locked} onChange={(p) => setQ(i, p)} />
          ))}
        </ol>
        {!locked && <button type="button" onClick={() => { setQuestions((qs) => [...qs, { text: '', answer: '', acceptedAnswers: [], explanation: null }]); touch() }} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-[#3c4a9e] ring-1 ring-[#C9D0EE] hover:bg-[#EEF0F8]">
          <Plus className="size-4" aria-hidden /> Add a question
        </button>}

        {(hasDraft || dirty) && (
          <SaveBar
            state={locked ? 'saved' : saving ? 'saving' : 'editing'}
            everSaved={!!props.savedAt}
            savedAt={props.savedAt}
            dirty={dirty}
            canSave={!busy && !saving}
            onSave={save}
            onEdit={() => setUnlocked(true)}
            onCancel={props.savedAt ? cancelEdit : undefined}
          />
        )}
      </Panel>
    </div>
  )
}

function padFacts(facts: string[]): string[] {
  const out = facts.slice(0, KEY_FACTS_PER_DAY)
  while (out.length < KEY_FACTS_PER_DAY) out.push('')
  return out
}

const iconBtn = 'flex size-8 shrink-0 items-center justify-center rounded-full text-[#8a8a9c] transition hover:bg-white hover:text-[#14153b]'

/** One key fact: read it, or edit it in place (pencil); the bin empties it but keeps its place to write a new one. */
function FactRow({ n, value, locked, onChange }: { n: number; value: string; locked: boolean; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(!value.trim())
  const editing = open && !locked
  const setEditing = setOpen
  return (
    <li className={cn('flex items-start gap-2.5 rounded-xl px-2 py-1.5', editing ? 'bg-[#F7F8FB] ring-1 ring-[#C9D0EE]' : 'hover:bg-[#F7F8FB]')}>
      <span className="st-num mt-1 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#EEF0F8] text-xs font-black text-[#3c4a9e]">{n}</span>
      {editing ? (
        <textarea
          value={value}
          rows={2}
          maxLength={200}
          autoFocus={!!value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type a must-remember fact"
          className="ml min-h-10 flex-1 resize-y rounded-lg border border-[#E6E8F0] bg-white px-3 py-2 text-sm leading-snug focus:border-[#5B6BC0] focus:outline-none"
        />
      ) : (
        <p className="ml min-w-0 flex-1 py-1 text-sm leading-snug">{value || <span className="text-[#8a8a9c]">No fact</span>}</p>
      )}
      {!locked && <div className="flex shrink-0 items-center">
        {editing ? (
          <button type="button" onClick={() => setEditing(false)} disabled={!value.trim()} aria-label={`Done editing fact ${n}`} className={cn(iconBtn, 'text-[#3c4a9e] disabled:opacity-30')}>
            <Check className="size-4" aria-hidden />
          </button>
        ) : (
          <button type="button" onClick={() => setEditing(true)} aria-label={`Edit fact ${n}`} className={iconBtn}>
            <Pencil className="size-3.5" aria-hidden />
          </button>
        )}
        <button type="button" onClick={() => { onChange(''); setEditing(true) }} disabled={!value} aria-label={`Delete fact ${n}`} className={cn(iconBtn, 'hover:bg-red-50 hover:text-red-600 disabled:opacity-30')}>
          <Trash2 className="size-3.5" aria-hidden />
        </button>
      </div>}
    </li>
  )
}

const smallBtn = 'inline-flex h-8 items-center gap-1 rounded-full bg-white px-2.5 text-xs font-bold text-[#3c4a9e] ring-1 ring-[#C9D0EE] hover:bg-[#EEF0F8] disabled:opacity-30'

/**
 * One fill-in-the-blank question: read it, or edit it in place (pencil). While editing, the sentence is typed in
 * full and each word becomes a chip: tap the word students must fill in, then move the gap or make it longer or
 * shorter word by word. The bin empties the question but keeps its place to write a new one.
 */
function QuestionRow({ n, q, locked, onChange }: { n: number; q: DeskQuestion; locked: boolean; onChange: (p: Partial<DeskQuestion>) => void }) {
  const [open, setOpen] = useState(!q.text.replace(BLANK, '').trim())
  const editing = open && !locked
  const setEditing = setOpen
  const [sentence, setSentence] = useState(() => blankToWords(q.text, q.answer).words.join(' '))
  const [gap, setGap] = useState(() => {
    const b = blankToWords(q.text, q.answer)
    return { start: b.start, end: b.end }
  })
  const words = sentence.split(/\s+/).filter(Boolean)
  const draft: BlankWords = { words, start: gap.start, end: gap.end }

  function apply(next: BlankWords, text = sentence) {
    setGap({ start: next.start, end: next.end })
    const out = next.start >= 0 ? wordsToBlank(next) : { text: text.trim(), answer: '' }
    onChange(out)
  }

  function typeSentence(text: string) {
    setSentence(text)
    // Keep the same word hidden if it is still in the sentence; otherwise ask for a new pick.
    const ws = text.split(/\s+/).filter(Boolean)
    const at = q.answer ? text.indexOf(q.answer) : -1
    const next = at >= 0 ? blankToWords(text.slice(0, at) + BLANK + text.slice(at + q.answer.length), q.answer) : { words: ws, start: -1, end: -1 }
    apply({ words: ws, start: next.start, end: next.end }, text)
  }

  function clear() {
    setSentence('')
    setGap({ start: -1, end: -1 })
    onChange({ text: '', answer: '', acceptedAnswers: [], explanation: null })
    setEditing(true)
  }

  const empty = !sentence.trim()
  return (
    <li className={cn('rounded-xl p-3 ring-1', editing ? 'bg-white ring-[#C9D0EE]' : 'bg-[#F7F8FB] ring-[#EEF0F5]')}>
      <div className="flex items-start gap-2">
        <span className="st-num mt-1.5 shrink-0 text-xs font-black text-[#5B6BC0]">Q{n}</span>
        <p className="min-w-0 flex-1 py-1 text-sm leading-relaxed">
          {empty ? <span className="text-[#8a8a9c]">Empty: type a sentence below</span> : <BlankPreview text={q.text} answer={q.answer} />}
        </p>
        {!locked && <div className="flex shrink-0 items-center">
          {editing ? (
            <button type="button" onClick={() => setEditing(false)} disabled={empty || gap.start < 0} aria-label={`Done editing question ${n}`} className={cn(iconBtn, 'text-[#3c4a9e] disabled:opacity-30')}>
              <Check className="size-4" aria-hidden />
            </button>
          ) : (
            <button type="button" onClick={() => setEditing(true)} aria-label={`Edit question ${n}`} className={iconBtn}>
              <Pencil className="size-3.5" aria-hidden />
            </button>
          )}
          <button type="button" onClick={clear} disabled={empty} aria-label={`Delete question ${n}`} className={cn(iconBtn, 'hover:bg-red-50 hover:text-red-600 disabled:opacity-30')}>
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        </div>}
      </div>

      {editing ? (
        <div className="mt-2 space-y-3">
          <label className="block">
            <span className="text-[11px] font-bold text-[#5f6178]">The full sentence, with the answer in it</span>
            <textarea
              value={sentence}
              rows={2}
              maxLength={400}
              onChange={(e) => typeSentence(e.target.value)}
              placeholder="e.g. The Nobel Prize was started by Alfred Nobel."
              className="mt-0.5 w-full resize-y rounded-lg border border-[#E6E8F0] bg-white px-2.5 py-2 text-sm leading-snug focus:border-[#5B6BC0] focus:outline-none"
            />
          </label>

          {words.length > 0 && (
            <div>
              <p className="text-[11px] font-bold text-[#5f6178]">{gap.start < 0 ? 'Tap the word students must fill in' : 'The highlighted word is the blank'}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {words.map((w, i) => {
                  const hidden = gap.start >= 0 && i >= gap.start && i <= gap.end
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={!canHideWord(w)}
                      onClick={() => apply({ words, start: i, end: i })}
                      aria-pressed={hidden}
                      className={cn(
                        'min-h-8 rounded-lg px-2 text-sm transition',
                        hidden ? 'bg-[#5B6BC0] font-bold text-white' : 'bg-[#F2F3F8] text-[#14153b] hover:bg-[#DDE2F6]',
                        'disabled:cursor-default disabled:bg-transparent disabled:text-[#8a8a9c]',
                      )}
                    >
                      {w}
                    </button>
                  )
                })}
              </div>
              {gap.start >= 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => apply(moveBlank(draft, -1))} disabled={moveBlank(draft, -1) === draft} className={smallBtn}>
                    <ArrowLeft className="size-3.5" aria-hidden /> Move left
                  </button>
                  <button type="button" onClick={() => apply(moveBlank(draft, 1))} disabled={moveBlank(draft, 1) === draft} className={smallBtn}>
                    Move right <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                  <button type="button" onClick={() => apply(resizeBlank(draft, 1))} disabled={resizeBlank(draft, 1) === draft} className={smallBtn}>
                    <Plus className="size-3.5" aria-hidden /> One more word
                  </button>
                  <button type="button" onClick={() => apply(resizeBlank(draft, -1))} disabled={resizeBlank(draft, -1) === draft} className={smallBtn}>
                    <Minus className="size-3.5" aria-hidden /> One word less
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            <label>
              <span className="text-[11px] font-bold text-[#5f6178]">Also accept (comma between)</span>
              <input value={q.acceptedAnswers.join(', ')} onChange={(e) => onChange({ acceptedAnswers: e.target.value.split(',').map((x) => x.trimStart()) })} className="mt-0.5 h-9 w-full rounded-lg border border-[#E6E8F0] bg-white px-2.5 text-sm focus:border-[#5B6BC0] focus:outline-none" />
            </label>
            <label>
              <span className="text-[11px] font-bold text-[#5f6178]">Why (shown after answering)</span>
              <input value={q.explanation ?? ''} onChange={(e) => onChange({ explanation: e.target.value })} className="mt-0.5 h-9 w-full rounded-lg border border-[#E6E8F0] bg-white px-2.5 text-sm focus:border-[#5B6BC0] focus:outline-none" />
            </label>
          </div>
        </div>
      ) : (
        q.acceptedAnswers.filter(Boolean).length > 0 && <p className="mt-1.5 pl-7 text-[11px] text-[#5f6178]">Also right: {q.acceptedAnswers.filter(Boolean).join(', ')}</p>
      )}
    </li>
  )
}

/**
 * The bar under the day's draft. Editing: says what is waiting and offers Save day (and Cancel for a saved day).
 * Saved: a calm confirmation with when it was saved, and Edit to open the day again.
 */
function SaveBar(props: {
  state: 'editing' | 'saving' | 'saved'
  everSaved: boolean
  savedAt: string | null
  dirty: boolean
  canSave: boolean
  onSave: () => void
  onEdit: () => void
  onCancel?: () => void
}) {
  if (props.state === 'saved') {
    return (
      <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-[#EEF0F8] p-3 ring-1 ring-[#C9D0EE] sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#5B6BC0] text-white">
            <Check className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-[#14153b]">Day saved · students see it</p>
            {props.savedAt && (
              <p className="text-xs text-[#5f6178]">
                Saved <LocalTime value={props.savedAt} />
              </p>
            )}
          </div>
        </div>
        <button type="button" onClick={props.onEdit} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-sm font-bold text-[#3c4a9e] ring-1 ring-[#C9D0EE] hover:bg-[#F7F8FB]">
          <Pencil className="size-3.5" aria-hidden /> Edit day
        </button>
      </div>
    )
  }
  const heading = props.dirty ? 'You have unsaved changes' : props.everSaved ? 'Editing a saved day' : 'Not saved yet'
  const hint = props.everSaved
    ? 'Save the day to keep your changes.'
    : 'Check the topic, key facts and questions, then save the day so it is ready for students.'
  return (
    <div className="sticky bottom-3 z-10 mt-5 flex flex-col gap-3 rounded-2xl bg-white/95 p-3 shadow-[0_10px_30px_-12px_rgba(20,21,59,0.45)] ring-1 ring-[#f2b705]/70 backdrop-blur sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f2b705]/25 text-[#14153b]">
          <Pencil className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-[#14153b]">{heading}</p>
          <p className="text-xs leading-snug text-[#5f6178]">{hint}</p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        {props.onCancel && (
          <button type="button" onClick={props.onCancel} disabled={props.state === 'saving'} className="inline-flex h-10 flex-1 items-center justify-center rounded-full px-4 text-sm font-bold text-[#5f6178] ring-1 ring-[#E6E8F0] hover:bg-[#F7F8FB] disabled:opacity-40 sm:flex-none">
            Cancel
          </button>
        )}
        <button type="button" onClick={props.onSave} disabled={!props.canSave} className="st-start !h-10 flex-1 !px-5 !text-sm disabled:opacity-40 disabled:!shadow-none disabled:[animation:none] sm:flex-none">
          {props.state === 'saving' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
          {props.state === 'saving' ? 'Saving…' : 'Save day'}
        </button>
      </div>
    </div>
  )
}
