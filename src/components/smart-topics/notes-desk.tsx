'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, Eye, FileText, Image as ImageIcon, Languages, Loader2, Pencil, Plus, RotateCw, Sparkles, Trash2, UploadCloud, X } from 'lucide-react'
import { ConnectionLostError, readKeptAlive } from '@/lib/keep-alive'
import { ACCEPT_PAGES } from '@/modules/storage/domain/content-type'
import { sendFile } from '@/modules/storage/client/upload'
import { cn } from '@/lib/utils'
import { LocalTime } from '@/components/local-time'
import { OPTIONS_PER_QUESTION } from '@/modules/mentorship/domain/choice-question'
import { KEY_FACTS_PER_DAY, QUESTIONS_PER_DAY } from '@/modules/mentorship/domain/day-content'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { filesIn, noteLanguage, NOTE_LANGUAGES, NOTE_LANGUAGE_NAME, type NoteLanguage } from '@/modules/mentorship/domain/note-language'

export interface DeskFile {
  id: string
  filename: string
  pageCount: number
  bytes: number
  contentType: string
  language: string
}

export interface DeskQuestion {
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
  textMl: string | null
  optionsMl: string[]
  explanationMl: string | null
  /** What the translation check doubted, until a person approves. */
  mlNote: string | null
  /** The Malayalam on the server is approved for this English. */
  mlApproved: boolean
  /** The English was changed here and the Malayalam was not. */
  mlStale?: boolean
}

const LETTERS = ['A', 'B', 'C', 'D']
const emptyQuestion = (): DeskQuestion => ({ text: '', options: Array(OPTIONS_PER_QUESTION).fill(''), correctIndex: -1, explanation: null, textMl: null, optionsMl: Array(OPTIONS_PER_QUESTION).fill(''), explanationMl: null, mlNote: null, mlApproved: false })
const isWritten = (q: DeskQuestion) => q.text.trim().length > 0 || q.options.some((o) => o.trim())

interface Upload {
  key: number
  name: string
  state: 'waiting' | 'uploading' | 'done' | 'failed'
  note?: string
}

const NOT_SET_UP = 'not-set-up'
const mb = (b: number) => (b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`)
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

async function postJson(url: string, body: unknown, method = 'POST', /** The route keeps its connection alive (keepAliveJson). */ kept = false): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  const request = fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  try {
    const { ok, status, body: data } = kept ? await readKeptAlive<Record<string, unknown>>(request) : await request.then(async (res) => ({ ok: res.ok, status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> }))
    if (ok) return { ok: true, data }
    return { ok: false, error: status === 503 ? NOT_SET_UP : String(data.error ?? 'Something went wrong') }
  } catch (err) {
    return { ok: false, error: err instanceof ConnectionLostError ? err.message : 'No answer from the server. Check the internet connection and try again.' }
  }
}

/** A window panel: a header bar with a numbered step, then its body. */
function Panel({ step, title, right, children, tone = 'plain' }: { step: number; title: string; right?: React.ReactNode; children: React.ReactNode; tone?: 'plain' | 'live' }) {
  return (
    <section className={cn('overflow-hidden rounded-2xl bg-surface ring-1', tone === 'live' ? 'ring-[#1e3a8a]/50' : 'ring-[#E6E8F0]')}>
      <header className="flex items-center gap-2.5 border-b border-[#EEF0F5] bg-[#F7F8FB] px-4 py-2.5">
        <span className="st-num flex size-6 shrink-0 items-center justify-center rounded-full bg-night text-[11px] font-semibold text-on-night">{step}</span>
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</h3>
        {right}
      </header>
      <div className="p-4">{children}</div>
    </section>
  )
}

/**
 * One day of the programme, for the director: its handwritten notes (as many PDFs and photos as the topic
 * needs, added any time ahead of the day), the AI reading ALL of them into 5 key facts and 10 multiple-choice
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
  /** Fill-in-the-blank questions the day still has from before MCQs; reading the notes again replaces them. */
  oldBlankCount?: number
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
  // Which set the next picked files belong to.
  const picking = useRef<NoteLanguage>('en')
  const [uploads, setUploads] = useState<Upload[]>([])
  const [dragging, setDragging] = useState<NoteLanguage | null>(null)
  const [reading, setReading] = useState(false)
  const [translating, setTranslating] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [banking, setBanking] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  // English and Malayalam can be added side by side, also while the AI reads: these keep it to one read at a time.
  const uploading = useRef(0)
  const nextKey = useRef(0)
  const readWanted = useRef(false)
  const readRunning = useRef(false)
  const filesNow = useRef(files)
  useEffect(() => {
    filesNow.current = files
  }, [files])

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

  // The AI reads one set, since both say the same thing: English when there is one.
  const readFiles = filesIn(files, 'en')
  const busy = reading || translating || uploads.some((u) => u.state === 'uploading' || u.state === 'waiting')
  const hasDraft = props.keyFacts.length > 0 || props.questions.length > 0
  const locked = !!props.savedAt && hasDraft && !unlocked

  /** Reads the notes; a file that arrives while it runs is picked up by one more read. */
  async function readWithAi() {
    readWanted.current = true
    if (readRunning.current) return
    readRunning.current = true
    try {
      while (readWanted.current && uploading.current === 0) {
        readWanted.current = false
        await readOnce()
      }
    } finally {
      readRunning.current = false
    }
  }

  async function readOnce() {
    setReading(true)
    setElapsed(0)
    setMessage(null)
    const res = await postJson(`/api/smart-topics/programmes/${programmeId}/days/${dayNumber}/generate`, {}, 'POST', true)
    setReading(false)
    if (!res.ok) {
      setMessage({ tone: 'error', text: res.error === NOT_SET_UP ? 'AI is not set up yet (no Azure OpenAI or OpenAI key is configured).' : res.error })
      return
    }
    const r = res.data as { keyFacts: number; questions: number; files: number; source?: string }
    const short = r.questions > 0 && r.questions < QUESTIONS_PER_DAY ? `Only ${r.questions} of ${QUESTIONS_PER_DAY} questions could be used. Press "Read again", or add the missing ones below.` : null
    setMessage(
      r.source === 'offline'
        ? { tone: 'error', text: 'Only the topic name was set: AI is not set up yet (Azure OpenAI or an OpenAI key), so the handwriting could not be read.' }
        : short
          ? { tone: 'error', text: short }
          : { tone: 'ok', text: `Read ${r.files} ${r.files === 1 ? 'file' : 'files'}: ${r.keyFacts} key facts and ${r.questions} questions. Look them over below.` },
    )
    setDirty(false)
    router.refresh()
    if (r.questions > 0) await translate()
    if (r.source !== 'offline') await bankPractice(true, short)
  }

  /** The practice questions printed after the notes go to the question bank. `quiet`: say nothing when there are none. `warning`: stays on screen beside the result. */
  async function bankPractice(quiet = false, warning: string | null = null) {
    setBanking(true)
    const res = await postJson(`/api/smart-topics/programmes/${programmeId}/days/${dayNumber}/practice-questions`, {}, 'POST', true)
    setBanking(false)
    if (!res.ok) return setMessage({ tone: 'error', text: `The practice questions were not added: ${res.error === NOT_SET_UP ? 'AI is not set up yet.' : res.error}` })
    const { added } = res.data as { added: number }
    if (added > 0) setMessage({ tone: warning ? 'error' : 'ok', text: `${warning ? `${warning} ` : ''}${added} practice questions from the notes are waiting for approval in the question bank.` })
    else if (!quiet) setMessage({ tone: 'ok', text: 'No new practice questions in these notes.' })
    router.refresh()
  }

  /** The Malayalam (or English) of the day's stored questions, checked against the original. */
  async function translate() {
    setTranslating(true)
    const res = await postJson(`/api/smart-topics/programmes/${programmeId}/question-language`, { kind: 'day', ref: dayNumber, action: 'prepare' })
    setTranslating(false)
    if (!res.ok) return setMessage({ tone: 'error', text: `Malayalam was not added: ${res.error === NOT_SET_UP ? 'AI is not set up yet.' : res.error}` })
    router.refresh()
  }

  async function approveMalayalam() {
    setTranslating(true)
    const res = await postJson(`/api/smart-topics/programmes/${programmeId}/question-language`, { kind: 'day', ref: dayNumber, action: 'approve-all' })
    setTranslating(false)
    if (!res.ok) return setMessage({ tone: 'error', text: res.error })
    const { approved, left } = res.data as { approved: number; left: number }
    setMessage({ tone: left ? 'error' : 'ok', text: left ? `${approved} approved. ${left} flagged: press Edit day, check them, then save.` : `Malayalam approved for ${approved} questions.` })
    router.refresh()
  }

  async function addFiles(list: FileList | File[], language: NoteLanguage) {
    const picked = Array.from(list).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    if (picked.length === 0) return
    setMessage(null)
    const rows: Upload[] = picked.map((f) => ({ key: nextKey.current++, name: f.name, state: 'waiting' }))
    setUploads((all) => [...all, ...rows])
    uploading.current++
    let ok = 0
    for (let i = 0; i < picked.length; i++) {
      const file = picked[i]
      const key = rows[i].key
      const patch = (p: Partial<Upload>) => setUploads((all) => all.map((u) => (u.key === key ? { ...u, ...p } : u)))
      patch({ state: 'uploading' })
      try {
        const owner = { as: 'teacher', programmeId, dayNumber }
        const sent = await sendFile('/api/smart-topics/files/presign', file, owner)
        const done = await postJson('/api/smart-topics/files', { ...owner, ...sent, language })
        if (!done.ok) throw new Error(done.error === NOT_SET_UP ? 'File storage is not set up yet.' : done.error)
        patch({ state: 'done' })
        ok++
      } catch (err) {
        patch({ state: 'failed', note: err instanceof Error ? err.message : 'Failed' })
      }
    }
    uploading.current--
    router.refresh()
    setUploads((all) => all.filter((u) => u.state !== 'done'))
    if (ok > 0) {
      // A new file in the set the AI reads changes what the day covers: read that set again. A Malayalam
      // copy beside English notes changes nothing to read.
      if (language === 'en' || !filesNow.current.some((f) => noteLanguage(f.language) === 'en')) readWanted.current = true
      else if (!readWanted.current && !readRunning.current) setMessage({ tone: 'ok', text: 'Malayalam notes added. Students can switch to them on the day.' })
    }
    // Once the last upload is in, so a day's two sets are read once.
    if (readWanted.current && uploading.current === 0) await readWithAi()
  }

  async function refile(file: DeskFile) {
    const to: NoteLanguage = noteLanguage(file.language) === 'en' ? 'ml' : 'en'
    setRemoving(file.id)
    const res = await postJson(`/api/smart-topics/programmes/${programmeId}/files/${file.id}`, { language: to }, 'PATCH')
    setRemoving(null)
    if (!res.ok) return setMessage({ tone: 'error', text: res.error })
    router.refresh()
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
    const written = questions.filter(isWritten)
    const bad = questions.findIndex((q) => isWritten(q) && (!q.text.trim() || q.options.some((o) => !o.trim()) || q.correctIndex < 0))
    if (bad >= 0) {
      const q = questions[bad]
      const what = !q.text.trim() ? 'write the question' : q.options.some((o) => !o.trim()) ? `fill in all ${OPTIONS_PER_QUESTION} options` : 'tick the right option'
      return setMessage({ tone: 'error', text: `Question ${bad + 1}: ${what}.` })
    }
    // Saving replaces every question: on a day that only has the old blanks, that would leave it with no quick check.
    if (written.length === 0 && (props.oldBlankCount ?? 0) > 0) {
      const go = window.confirm(`Saving removes this day's ${props.oldBlankCount} old fill-in-the-blank questions, and the day will have no quick check. Press "Read again" first to get MCQs. Save anyway?`)
      if (!go) return
    }
    const stale = questions.findIndex((q) => isWritten(q) && q.mlStale && q.textMl?.trim())
    if (stale >= 0 && !window.confirm(`Question ${stale + 1}: the English changed but the Malayalam did not. Save anyway?`)) return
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
    const english = 'text' in p || 'options' in p || 'explanation' in p
    const malayalam = 'textMl' in p || 'optionsMl' in p || 'explanationMl' in p
    setQuestions((qs) => qs.map((q, k) => (k === i ? { ...q, ...p, mlStale: malayalam ? false : english && q.textMl ? true : q.mlStale } : q)))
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
  const untranslated = props.questions.filter((q) => !q.textMl).length
  const unapproved = props.questions.filter((q) => q.textMl && !q.mlApproved).length

  return (
    <div className="space-y-4">
      {/* The day's header */}
      <div className="flex items-center gap-3 rounded-2xl bg-lilac px-4 py-3.5 text-fg">
        <Link
          href={`${props.base}&day=${Math.max(1, dayNumber - 1)}`}
          scroll={false}
          aria-label="Previous day"
          className={cn('flex size-9 shrink-0 items-center justify-center rounded-full bg-surface/70 hover:opacity-80', dayNumber === 1 && 'pointer-events-none opacity-30')}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-fg">Day {dayNumber}</p>
          <p className="truncate text-lg leading-tight font-semibold">{props.title && !/^Day \d+$/.test(props.title) ? props.title : 'No topic yet'}</p>
        </div>
        <span
          className={cn(
            'hidden shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold sm:inline',
            status === 'ready' ? 'bg-[#1e3a8a] text-white' : status === 'draft' || status === 'notes' ? 'bg-[#f2b705] text-[#14153b]' : 'bg-surface text-fg-2',
          )}
        >
          {status === 'ready' ? (unlocked ? 'Editing' : 'Saved') : status === 'draft' ? 'Not saved' : status === 'notes' ? 'Not read yet' : 'Empty'}
        </span>
        {locked && (
          <button type="button" onClick={() => setUnlocked(true)} aria-label={`Edit day ${dayNumber}`} title="Edit this day" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-fg hover:opacity-80">
            <Pencil className="size-4" aria-hidden />
          </button>
        )}
        <Link
          href={`${props.base}&day=${Math.min(PROGRAMME_DAYS, dayNumber + 1)}`}
          scroll={false}
          aria-label="Next day"
          className={cn('flex size-9 shrink-0 items-center justify-center rounded-full bg-surface hover:opacity-80', dayNumber === PROGRAMME_DAYS && 'pointer-events-none opacity-30')}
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
              <li key={f.id} className="flex items-center gap-1.5 rounded-xl bg-[#F7F8FB] px-2.5 py-2.5 sm:gap-3 sm:px-3">
                <span className="st-num hidden w-4 shrink-0 text-center text-xs font-semibold text-[#8a8a9c] sm:block">{i + 1}</span>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface text-[#1e3a8a] shadow-soft">
                  {f.contentType.startsWith('image/') ? <ImageIcon className="size-4" aria-hidden /> : <FileText className="size-4" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{f.filename}</span>
                  <span className="st-num block text-xs text-[#5f6178]">
                    {f.pageCount} {f.pageCount === 1 ? 'page' : 'pages'} · {mb(f.bytes)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => refile(f)}
                  disabled={busy || removing === f.id}
                  title="Tap to change the language"
                  aria-label={`${f.filename} is ${NOTE_LANGUAGE_NAME[noteLanguage(f.language)]}. Change language`}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--pc-em)_14%,transparent)] px-3 text-xs font-bold text-[color:var(--pc-em)] enabled:hover:opacity-80"
                >
                  {noteLanguage(f.language) === 'ml' ? 'മല' : 'EN'}
                  <ArrowLeftRight className="size-3" aria-hidden />
                </button>
                <a href={`/api/smart-topics/files/${f.id}`} target="_blank" rel="noreferrer" aria-label={`Open ${f.filename}`} className="flex size-9 shrink-0 items-center justify-center rounded-full text-[#5f6178] hover:bg-surface hover:text-[#14153b]">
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
        <input ref={input} type="file" multiple accept={ACCEPT_PAGES} className="sr-only" aria-label="Add notes for this day" onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void addFiles(f, picking.current) }} />
        <div className="grid gap-2 sm:grid-cols-2">
          {NOTE_LANGUAGES.map((l) => {
            const count = files.filter((f) => noteLanguage(f.language) === l).length
            return (
              <button
                key={l}
                type="button"
                onClick={() => { picking.current = l; input.current?.click() }}
                onDragOver={(e) => { e.preventDefault(); setDragging(l) }}
                onDragLeave={() => setDragging(null)}
                onDrop={(e) => { e.preventDefault(); setDragging(null); void addFiles(e.dataTransfer.files, l) }}
                className={cn(
                  'flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition',
                  dragging === l ? 'border-[var(--pc-em)] bg-canvas' : 'border-border hover:border-[var(--pc-em)] hover:bg-canvas',
                )}
              >
                <UploadCloud className="size-7 text-[color:var(--pc-em)]" aria-hidden />
                <span className="text-sm font-semibold">{count ? 'Add more' : 'Add'} {NOTE_LANGUAGE_NAME[l]} notes</span>
                <span className="text-xs text-fg-2">{count ? `${count} ${count === 1 ? 'file' : 'files'} added` : 'PDFs or photos · drop them here'}</span>
              </button>
            )
          })}
        </div>
        </>}

        {uploads.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {uploads.map((u) => (
              <li key={u.key} className="flex items-center gap-2 text-sm">
                {u.state === 'done' ? <Check className="size-4 text-emerald-600" aria-hidden /> : u.state === 'failed' ? <X className="size-4 text-red-600" aria-hidden /> : <Loader2 className={cn('size-4', u.state === 'uploading' ? 'animate-spin text-[#1e3a8a]' : 'text-[#C9CDDC]')} aria-hidden />}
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
            <span className="relative flex size-14 shrink-0 items-center justify-center rounded-2xl bg-night text-on-night">
              <Sparkles className="size-6 animate-pulse" aria-hidden />
              <span className="absolute inset-0 animate-ping rounded-2xl ring-2 ring-[#1e3a8a]/40" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                Reading {readFiles.length === 0 ? 'the notes' : `${readFiles.length} ${readFiles.length === 1 ? 'file' : 'files'}`}, then checking the draft against them
              </p>
              <p className="st-num mt-0.5 text-xs text-[#5f6178]">{mmss(elapsed)} · usually 2–5 minutes · keep this page open</p>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[#EEF0F5]">
                <span className="block h-full w-1/3 animate-[st-slide_1.6s_ease-in-out_infinite] rounded-full bg-[#1e3a8a]" />
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-sm text-[#3b4057]">
              {files.length === 0
                ? 'Add the notes first.'
                : `${KEY_FACTS_PER_DAY} key facts and ${QUESTIONS_PER_DAY} multiple-choice questions, from ${readFiles.length} ${readFiles.length === 1 ? 'file' : 'files'}, checked twice against the notes.`}
            </p>
            {files.length > 0 && (
              <button type="button" onClick={() => bankPractice()} disabled={busy || banking} className="pill-btn shrink-0 justify-center border border-[#E6E8F0] bg-surface disabled:opacity-50">
                {banking ? 'Adding…' : 'Practice questions to bank'}
              </button>
            )}
            <button type="button" onClick={readWithAi} disabled={busy || banking || locked || files.length === 0} className="pill-btn pill-btn-yellow shrink-0 justify-center disabled:opacity-50">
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
          <input readOnly={locked} value={title} onChange={(e) => { setTitle(e.target.value); touch() }} placeholder={`Day ${dayNumber}`} className="mt-1 h-10 w-full rounded-xl border border-[#E6E8F0] bg-surface px-3 text-sm font-semibold focus:border-[#1e3a8a] focus:outline-none" />
        </label>

        <p className="mt-5 mb-2 text-xs font-bold text-[#5f6178]">Key facts · students tick each one before the quick check</p>
        <ol className="space-y-2">
          {facts.map((f, i) => (
            <FactRow key={rowKey(i)} n={i + 1} value={f} locked={locked} onChange={(v) => setFact(i, v)} />
          ))}
        </ol>

        <div className="mt-6 mb-2 flex items-end justify-between gap-2">
          <p className="text-xs font-bold text-[#5f6178]">Multiple choice · students get {QUESTIONS_PER_DAY} · 60% right saves the day</p>
          <span className="st-num text-xs font-bold text-[#8a8a9c]">{questions.filter(isWritten).length} written</span>
        </div>
        {(props.oldBlankCount ?? 0) > 0 && (
          <p className="mb-3 rounded-xl bg-[#FFF6DC] px-3.5 py-2.5 text-xs font-semibold text-[#6b4f00]">
            {props.questions.length > 0
              ? `This day also has ${props.oldBlankCount} old fill-in-the-blank questions. Students no longer get them; saving the day removes them.`
              : `This day still has ${props.oldBlankCount} old fill-in-the-blank questions. Read the notes again to get multiple-choice questions.`}
          </p>
        )}
        {(untranslated > 0 || (locked && unapproved > 0)) && (
          <div className="mb-3 flex flex-col gap-2 rounded-xl bg-canvas px-3.5 py-2.5 sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-xs font-semibold text-fg-2">
              {translating ? (
                'Adding and checking Malayalam. About a minute, keep this page open.'
              ) : untranslated > 0 ? (
                dirty ? 'Save first, then add the Malayalam.' : `${untranslated} ${untranslated === 1 ? 'question has' : 'questions have'} no Malayalam yet.`
              ) : (
                `Malayalam of ${unapproved} ${unapproved === 1 ? 'question waits' : 'questions wait'} for your approval. Read them below.`
              )}
            </p>
            {untranslated > 0 ? (
              <button type="button" onClick={translate} disabled={busy || dirty} className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-night px-4 text-xs font-bold text-on-night disabled:opacity-40">
                {translating ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Languages className="size-3.5" aria-hidden />} Add Malayalam
              </button>
            ) : (
              <button type="button" onClick={approveMalayalam} disabled={busy} className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-night px-4 text-xs font-bold text-on-night disabled:opacity-40">
                {translating ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />} Approve Malayalam
              </button>
            )}
          </div>
        )}
        <ol className="space-y-3">
          {questions.map((q, i) => (
            <QuestionRow key={rowKey(i)} n={i + 1} q={q} locked={locked} onChange={(p) => setQ(i, p)} />
          ))}
        </ol>
        {!locked && <button type="button" onClick={() => { setQuestions((qs) => [...qs, emptyQuestion()]); touch() }} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-[#3c4a9e] ring-1 ring-[#C9D0EE] hover:bg-[#EEF0F8]">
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

const iconBtn = 'flex size-8 shrink-0 items-center justify-center rounded-full text-[#8a8a9c] transition hover:bg-surface hover:text-[#14153b]'

/** One key fact: read it, or edit it in place (pencil); the bin empties it but keeps its place to write a new one. */
function FactRow({ n, value, locked, onChange }: { n: number; value: string; locked: boolean; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(!value.trim())
  const editing = open && !locked
  const setEditing = setOpen
  return (
    <li className={cn('flex items-start gap-2.5 rounded-xl px-2 py-1.5', editing ? 'bg-[#F7F8FB] ring-1 ring-[#C9D0EE]' : 'hover:bg-[#F7F8FB]')}>
      <span className="st-num mt-1 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#EEF0F8] text-xs font-semibold text-[#3c4a9e]">{n}</span>
      {editing ? (
        <textarea
          value={value}
          rows={2}
          maxLength={200}
          autoFocus={!!value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type a must-remember fact"
          className="ml min-h-10 flex-1 resize-y rounded-lg border border-[#E6E8F0] bg-surface px-3 py-2 text-sm leading-snug focus:border-[#1e3a8a] focus:outline-none"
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

/**
 * One multiple-choice question: read it (the right option ticked), or edit it in place (pencil): the question,
 * its four options, a tap on the circle beside the right one, and why. The bin empties the question but keeps its
 * place to write a new one.
 */
function QuestionRow({ n, q, locked, onChange }: { n: number; q: DeskQuestion; locked: boolean; onChange: (p: Partial<DeskQuestion>) => void }) {
  const [open, setOpen] = useState(!isWritten(q))
  const editing = open && !locked
  const setEditing = setOpen
  const complete = q.text.trim().length > 0 && q.options.every((o) => o.trim()) && q.correctIndex >= 0
  const empty = !isWritten(q)

  function clear() {
    onChange(emptyQuestion())
    setEditing(true)
  }

  return (
    <li className={cn('rounded-xl p-3 ring-1', editing ? 'bg-surface ring-[#C9D0EE]' : 'bg-[#F7F8FB] ring-[#EEF0F5]')}>
      <div className="flex items-start gap-2">
        <span className="st-num mt-1.5 shrink-0 text-xs font-semibold text-[#1e3a8a]">Q{n}</span>
        {editing ? (
          <textarea
            value={q.text}
            rows={2}
            maxLength={400}
            autoFocus={!empty}
            onChange={(e) => onChange({ text: e.target.value })}
            placeholder="e.g. Who founded the SNDP Yogam?"
            aria-label={`Question ${n}`}
            className="min-h-10 min-w-0 flex-1 resize-y rounded-lg border border-[#E6E8F0] bg-surface px-2.5 py-2 text-sm leading-snug font-semibold focus:border-[#1e3a8a] focus:outline-none"
          />
        ) : (
          <p className="min-w-0 flex-1 py-1 text-sm leading-relaxed font-semibold">{q.text || <span className="font-normal text-[#8a8a9c]">Empty: write a question</span>}</p>
        )}
        {!locked && <div className="flex shrink-0 items-center">
          {editing ? (
            <button type="button" onClick={() => setEditing(false)} disabled={!complete} aria-label={`Done editing question ${n}`} className={cn(iconBtn, 'text-[#3c4a9e] disabled:opacity-30')}>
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

      {q.mlNote && (
        <p className="mt-2 rounded-lg bg-[#FFF6DC] px-2.5 py-1.5 text-xs font-semibold text-[#6b4f00] sm:ml-7">Check the Malayalam: {q.mlNote}</p>
      )}
      {q.mlStale && <p className="mt-2 text-xs font-semibold text-[#9a6b00] sm:pl-7">English changed: check the Malayalam below.</p>}

      {editing ? (
        <div className="mt-2 space-y-2 sm:pl-7">
          <p className="text-[11px] font-bold text-[#5f6178]">{q.correctIndex < 0 ? 'Write four options and tap the circle beside the right one' : 'The ticked option is the right answer'}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {q.options.map((o, i) => {
              const right = q.correctIndex === i
              return (
                <div key={i} className={cn('flex items-center gap-2 rounded-lg border bg-surface pr-1 pl-2', right ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-[#E6E8F0] focus-within:border-[#1e3a8a]')}>
                  <span className="st-num w-3 shrink-0 text-xs font-semibold text-[#8a8a9c]">{LETTERS[i]}</span>
                  <input
                    value={o}
                    maxLength={160}
                    onChange={(e) => onChange({ options: q.options.map((x, k) => (k === i ? e.target.value : x)) })}
                    placeholder={`Option ${LETTERS[i]}`}
                    aria-label={`Question ${n}, option ${LETTERS[i]}`}
                    className="h-9 min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => onChange({ correctIndex: i })}
                    aria-pressed={right}
                    aria-label={`Option ${LETTERS[i]} is the right answer`}
                    title="Mark as the right answer"
                    className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', right ? 'text-emerald-600' : 'text-[#C9CDDC] hover:text-emerald-600')}
                  >
                    <span className={cn('flex size-5 items-center justify-center rounded-full border-2', right ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-current')}>
                      {right && <Check className="size-3" strokeWidth={3} aria-hidden />}
                    </span>
                  </button>
                </div>
              )
            })}
          </div>
          <label className="block">
            <span className="text-[11px] font-bold text-[#5f6178]">Why (shown once the day is saved)</span>
            <input value={q.explanation ?? ''} onChange={(e) => onChange({ explanation: e.target.value })} className="mt-0.5 h-9 w-full rounded-lg border border-[#E6E8F0] bg-surface px-2.5 text-sm focus:border-[#1e3a8a] focus:outline-none" />
          </label>
          <div lang="ml" className="space-y-2 border-t border-border pt-2">
            <p className="text-[11px] font-bold text-fg-2">Malayalam · same options, same order</p>
            <textarea value={q.textMl ?? ''} rows={2} onChange={(e) => onChange({ textMl: e.target.value })} aria-label={`Question ${n} in Malayalam`} className="min-h-10 w-full resize-y rounded-lg border border-border bg-surface px-2.5 py-2 text-sm font-semibold focus:border-[var(--pc-em)] focus:outline-none" />
            <div className="grid gap-2 sm:grid-cols-2">
              {q.options.map((_, i) => (
                <label key={i} className={cn('flex items-center gap-2 rounded-lg border bg-surface px-2', q.correctIndex === i ? 'border-emerald-500' : 'border-border')}>
                  <span className="st-num w-3 shrink-0 text-xs font-semibold text-fg-2">{LETTERS[i]}</span>
                  <input value={q.optionsMl[i] ?? ''} onChange={(e) => onChange({ optionsMl: q.options.map((__, k) => (k === i ? e.target.value : (q.optionsMl[k] ?? ''))) })} aria-label={`Question ${n}, Malayalam option ${LETTERS[i]}`} className="h-9 min-w-0 flex-1 bg-transparent text-sm focus:outline-none" />
                </label>
              ))}
            </div>
            <input value={q.explanationMl ?? ''} onChange={(e) => onChange({ explanationMl: e.target.value })} aria-label={`Why, in Malayalam, question ${n}`} placeholder="Why, in Malayalam" className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm focus:border-[var(--pc-em)] focus:outline-none" />
          </div>
        </div>
      ) : (
        !empty && (
          <>
            <AnswerList options={q.options} correctIndex={q.correctIndex} />
            {q.textMl && (
              <div lang="ml" className="mt-2 border-t border-border pt-2">
                <p className="pl-7 text-sm leading-relaxed font-semibold">{q.textMl}</p>
                <AnswerList options={q.optionsMl} correctIndex={q.correctIndex} />
              </div>
            )}
          </>
        )
      )}
    </li>
  )
}

/** A question's four options as read-only chips, the right one ticked. */
function AnswerList({ options, correctIndex }: { options: string[]; correctIndex: number }) {
  return (
    <ul className="mt-1.5 grid gap-1 pl-7 sm:grid-cols-2">
      {options.map((o, i) => (
        <li key={i} className={cn('flex items-center gap-1.5 rounded-md px-2 py-1 text-xs', correctIndex === i ? 'bg-emerald-50 font-bold text-emerald-800' : 'text-[#3b4057]')}>
          <span className="st-num shrink-0 font-semibold text-[#8a8a9c]">{LETTERS[i]}</span>
          <span className="min-w-0 flex-1">{o || '…'}</span>
          {correctIndex === i && <Check className="size-3.5 shrink-0" strokeWidth={3} aria-label="Right answer" />}
        </li>
      ))}
    </ul>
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
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#1e3a8a] text-white">
            <Check className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#14153b]">Day saved · students see it</p>
            {props.savedAt && (
              <p className="text-xs text-[#5f6178]">
                Saved <LocalTime value={props.savedAt} />
              </p>
            )}
          </div>
        </div>
        <button type="button" onClick={props.onEdit} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-surface px-4 text-sm font-bold text-[#3c4a9e] ring-1 ring-[#C9D0EE] hover:bg-[#F7F8FB]">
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
          <p className="text-sm font-semibold text-[#14153b]">{heading}</p>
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
