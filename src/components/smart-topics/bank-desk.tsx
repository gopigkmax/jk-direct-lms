'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FileUp, Library, Loader2, Shuffle, Trash2, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BankOverview, SplitResult } from '@/modules/mentorship/application/use-cases'
import type { TopicBankSummary } from '@/modules/mentorship/domain/question-split'

const PHASES = [
  { from: 1, to: 25 },
  { from: 26, to: 50 },
  { from: 51, to: 75 },
  { from: 76, to: 90 },
]

const PLAN = [
  { label: 'Quick check', value: '10' },
  { label: '5-day exam', value: '5' },
  { label: 'Mega · day 25', value: '4' },
  { label: 'Mega · day 50', value: '3 new · 1 old' },
  { label: 'Mega · day 75', value: '3 new · 0–1 old' },
  { label: 'Final · day 90', value: '1 · 2 for 81–90' },
]

/** Phones and Windows often send a spreadsheet or CSV with a generic or odd type: go by the extension. */
const TYPE_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
}
const contentTypeOf = (file: File) => TYPE_BY_EXT[file.name.toLowerCase().split('.').pop() ?? ''] ?? file.type

async function errorOf(res: Response): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  return res.status === 503 ? 'Uploads or AI reading are not set up yet.' : (body.error ?? 'That did not work. Try again.')
}

/**
 * Configure → Question bank. Staff upload each topic's ready-made MCQs (PDF, photos, Word, Excel or CSV), then press
 * Split: every question gets ONE place (the day's quick check, its 5-day exam, a mega or the final), so nothing
 * repeats. Split only fills what is still empty, so it can be pressed again after more uploads.
 */
export function BankDesk({ programmeId, overview }: { programmeId: string; overview: BankOverview }) {
  const router = useRouter()
  const [splitting, setSplitting] = useState(false)
  const [result, setResult] = useState<SplitResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const shortTopics = [...new Set(overview.short.map((s) => s.dayNumber))]

  async function split() {
    setSplitting(true)
    setError(null)
    setResult(null)
    try {
      const res = await fetch(`/api/smart-topics/programmes/${programmeId}/bank/split`, { method: 'POST' })
      if (!res.ok) throw new Error(await errorOf(res))
      setResult((await res.json()) as SplitResult)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.')
    } finally {
      setSplitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-[#14153b] p-5 text-white sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-black tracking-tight">Question bank</h2>
            <p className="mt-1 text-sm text-white/70">Each question is used once: in a quick check or in one exam.</p>
          </div>
          <button
            type="button"
            onClick={split}
            disabled={splitting || overview.toSplit === 0}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#f2b705] px-5 text-sm font-black text-[#14153b] transition hover:bg-[#ffc81f] disabled:opacity-50"
          >
            {splitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Shuffle className="size-4" aria-hidden />}
            {splitting ? 'Splitting…' : overview.toSplit > 0 ? `Split ${overview.toSplit} questions` : 'Nothing to split'}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { n: overview.total, label: 'Questions' },
            { n: `${overview.topicsWithBank}/90`, label: 'Topics' },
            { n: overview.used, label: 'Placed' },
            { n: overview.total - overview.used, label: 'Spare' },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl bg-white/8 px-3 py-2.5 ring-1 ring-white/10">
              <p className="st-num text-xl leading-none font-black">{s.n}</p>
              <p className="mt-1 text-[11px] font-bold text-white/65">{s.label}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-2xl bg-white/5 p-3 text-[12px] sm:grid-cols-3">
          {PLAN.map((p) => (
            <p key={p.label} className="flex justify-between gap-2">
              <span className="text-white/65">{p.label}</span>
              <span className="font-bold text-[#f2b705]">{p.value}</span>
            </p>
          ))}
        </div>

        {result && (
          <p role="status" className="mt-4 rounded-xl bg-emerald-400/15 px-3 py-2 text-sm font-semibold text-emerald-200">
            {result.assigned} questions placed: {result.days} quick {result.days === 1 ? 'check' : 'checks'} and {result.exams} {result.exams === 1 ? 'exam' : 'exams'}.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-400/15 px-3 py-2 text-sm font-semibold text-red-200">
            {error}
          </p>
        )}
        {shortTopics.length > 0 && (
          <p className="mt-4 flex items-start gap-2 text-[13px] text-white/75">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[#f2b705]" aria-hidden />
            <span>
              Too few questions to fill every place for day {shortTopics.slice(0, 8).join(', ')}
              {shortTopics.length > 8 ? ` and ${shortTopics.length - 8} more` : ''}. Upload more for {shortTopics.length === 1 ? 'it' : 'them'}.
            </span>
          </p>
        )}
      </section>

      {PHASES.map((ph) => (
        <section key={ph.from}>
          <h3 className="mb-2 text-sm font-bold tracking-tight">
            Days {ph.from}–{ph.to}
          </h3>
          <ul className="sticker-flat divide-y divide-border px-2">
            {overview.topics
              .filter((t) => t.dayNumber >= ph.from && t.dayNumber <= ph.to)
              .map((t) => (
                <TopicRow key={t.dayNumber} programmeId={programmeId} topic={t} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** Uploading a topic's question-bank files (one after another) and clearing its spares. */
function useBankUpload(programmeId: string, dayNumber: number) {
  const router = useRouter()
  const [step, setStep] = useState<'idle' | 'uploading' | 'reading' | 'clearing'>('idle')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const endpoint = `/api/smart-topics/programmes/${programmeId}/bank/${dayNumber}`

  async function uploadOne(file: File): Promise<{ added: number; skipped: number }> {
    const meta = { filename: file.name, contentType: contentTypeOf(file) }
    setStep('uploading')
    const presign = await fetch(`${endpoint}/presign`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...meta, bytes: file.size }) })
    if (!presign.ok) throw new Error(await errorOf(presign))
    const signed = (await presign.json()) as { url: string; key: string; requiredHeaders: Record<string, string> }
    const put = await fetch(signed.url, { method: 'PUT', headers: signed.requiredHeaders, body: file })
    if (!put.ok) throw new Error('The upload did not go through. Try again.')
    setStep('reading')
    const read = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...meta, key: signed.key }) })
    if (!read.ok) throw new Error(await errorOf(read))
    return (await read.json()) as { added: number; skipped: number }
  }

  async function upload(files: File[]) {
    if (files.length === 0) return
    setNote(null)
    let added = 0
    let skipped = 0
    try {
      for (const file of files) {
        const out = await uploadOne(file)
        added += out.added
        skipped += out.skipped
      }
      setNote({ ok: true, text: `${added} added${skipped ? ` · ${skipped} skipped (no sure answer, not 4 options, or a repeat)` : ''}` })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'That did not work. Try again.'
      setNote({ ok: false, text: added ? `${added} added, then: ${msg}` : msg })
    } finally {
      setStep('idle')
      router.refresh()
    }
  }

  async function clear(spare: number) {
    if (!window.confirm(`Remove day ${dayNumber}'s ${spare} spare questions? Questions already in a quick check or an exam stay.`)) return
    setNote(null)
    setStep('clearing')
    try {
      const res = await fetch(endpoint, { method: 'DELETE' })
      if (!res.ok) throw new Error(await errorOf(res))
      router.refresh()
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'That did not work. Try again.' })
    } finally {
      setStep('idle')
    }
  }

  return { step, busy: step !== 'idle', note, upload, clear }
}

const ACCEPT = 'image/*,application/pdf,.docx,.xlsx,.csv'

function TopicRow({ programmeId, topic: t }: { programmeId: string; topic: BankOverview['topics'][number] }) {
  const input = useRef<HTMLInputElement>(null)
  const { step, busy, note, upload, clear } = useBankUpload(programmeId, t.dayNumber)
  const short = t.total > 0 && t.total < t.need

  return (
    <li className="px-2 py-3">
      <div className="flex items-center gap-3">
        <span className={cn('st-num flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-black', t.total === 0 ? 'bg-[#F0F1F7] text-[#5d6180]' : short ? 'bg-[#FFF6D6] text-[#6b4d00]' : 'bg-[#5B6BC0] text-white')}>{t.dayNumber}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{t.title ?? `Day ${t.dayNumber}`}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {t.total === 0 ? (
              'No questions yet'
            ) : (
              <>
                <span className="font-bold text-foreground">{t.total}</span> · {t.daily} quick check · {t.exams} exams · {t.spare} spare
                {short && <span className="font-semibold text-[#9a6b00]"> · needs {t.need}</span>}
              </>
            )}
          </span>
        </span>
        {t.spare > 0 && (
          <button type="button" onClick={() => clear(t.spare)} disabled={busy} aria-label={`Remove day ${t.dayNumber}'s spare questions`} className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50">
            {step === 'clearing' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
          </button>
        )}
        <input ref={input} type="file" multiple accept={ACCEPT} onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void upload(f) }} className="sr-only" aria-label={`Question bank file for day ${t.dayNumber}`} />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#14153b] px-3.5 text-[13px] font-bold text-white transition hover:bg-[#25275e] disabled:opacity-60"
        >
          {step === 'uploading' || step === 'reading' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}
          <span className="hidden sm:inline">{step === 'uploading' ? 'Uploading…' : step === 'reading' ? 'Reading…' : 'Upload'}</span>
        </button>
      </div>
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={cn('mt-2 pl-12 text-xs font-semibold', note.ok ? 'text-emerald-700' : 'text-red-600')}>
          {note.text}
        </p>
      )}
    </li>
  )
}

/**
 * The same question bank, inside one day of Configure → Notes: this topic's count, its upload (several files at
 * once, or dropped in), and how many went to the quick check and the exams. Split itself is on the Questions tab.
 */
export function DayBankPanel({ programmeId, topic: t }: { programmeId: string; topic: TopicBankSummary }) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const { step, busy, note, upload, clear } = useBankUpload(programmeId, t.dayNumber)
  const short = t.total > 0 && t.total < t.need

  return (
    <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-[#E6E8F0]">
      <header className="flex items-center gap-2.5 border-b border-[#EEF0F5] bg-[#F7F8FB] px-4 py-2.5">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#14153b] text-[#f2b705]">
          <Library className="size-3.5" aria-hidden />
        </span>
        <h3 className="min-w-0 flex-1 truncate text-sm font-extrabold">Question bank</h3>
        <Link href={`/smart-topics/${programmeId}/configure?tab=bank`} className="text-xs font-bold text-[#5B6BC0] hover:underline">
          Split on Questions tab
        </Link>
      </header>
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { n: t.total, label: 'Questions', tone: t.total === 0 ? 'bg-[#F7F8FB] text-[#5f6178]' : short ? 'bg-[#FFF6D6] text-[#6b4d00]' : 'bg-[#5B6BC0] text-white' },
            { n: t.daily, label: 'Quick check', tone: 'bg-[#EEF0F8] text-[#3c4a9e]' },
            { n: t.exams, label: 'Exams', tone: 'bg-[#EEF0F8] text-[#3c4a9e]' },
            { n: t.spare, label: 'Spare', tone: 'bg-[#F7F8FB] text-[#14153b]' },
          ].map((c) => (
            <div key={c.label} className={cn('rounded-xl px-3 py-2', c.tone)}>
              <p className="st-num text-lg leading-none font-black">{c.n}</p>
              <p className="mt-1 text-[11px] font-bold">{c.label}</p>
            </div>
          ))}
        </div>
        {short && <p className="text-xs font-semibold text-[#9a6b00]">This topic needs {t.need} to fill its quick check and every exam.</p>}

        <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" aria-label={`Question bank files for day ${t.dayNumber}`} onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void upload(f) }} />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); if (!busy) void upload(Array.from(e.dataTransfer.files)) }}
          className={cn(
            'flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition disabled:opacity-60',
            dragging ? 'border-[#5B6BC0] bg-[#EEF0F8]' : 'border-[#C9D0EE] hover:border-[#5B6BC0] hover:bg-[#F7F8FB]',
          )}
        >
          {busy && step !== 'clearing' ? <Loader2 className="size-6 animate-spin text-[#5B6BC0]" aria-hidden /> : <FileUp className="size-6 text-[#5B6BC0]" aria-hidden />}
          <span className="text-sm font-extrabold">{step === 'uploading' ? 'Uploading…' : step === 'reading' ? 'Reading the questions…' : t.total ? 'Add more questions to this topic' : "Upload this topic's questions"}</span>
          <span className="text-xs text-[#5f6178]">PDF, photos, Word, Excel or CSV · several at once · drop them here</span>
        </button>

        {t.spare > 0 && (
          <button type="button" onClick={() => clear(t.spare)} disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold text-[#5f6178] transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50">
            {step === 'clearing' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
            Remove the {t.spare} spare
          </button>
        )}
        {note && (
          <p role={note.ok ? 'status' : 'alert'} className={cn('text-sm font-semibold', note.ok ? 'text-emerald-700' : 'text-red-600')}>
            {note.text}
          </p>
        )}
      </div>
    </section>
  )
}
