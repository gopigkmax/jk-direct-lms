'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileUp, Loader2, Shuffle, Trash2, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BankOverview, SplitResult } from '@/modules/mentorship/application/use-cases'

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

function TopicRow({ programmeId, topic: t }: { programmeId: string; topic: BankOverview['topics'][number] }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<'idle' | 'uploading' | 'reading' | 'clearing'>('idle')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const endpoint = `/api/smart-topics/programmes/${programmeId}/bank/${t.dayNumber}`
  const busy = step !== 'idle'
  const short = t.total > 0 && t.total < t.need

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setNote(null)
    setStep('uploading')
    try {
      const meta = { filename: file.name, contentType: contentTypeOf(file) }
      const presign = await fetch(`${endpoint}/presign`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...meta, bytes: file.size }) })
      if (!presign.ok) throw new Error(await errorOf(presign))
      const signed = (await presign.json()) as { url: string; key: string; requiredHeaders: Record<string, string> }
      const put = await fetch(signed.url, { method: 'PUT', headers: signed.requiredHeaders, body: file })
      if (!put.ok) throw new Error('The upload did not go through. Try again.')
      setStep('reading')
      const read = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...meta, key: signed.key }) })
      if (!read.ok) throw new Error(await errorOf(read))
      const out = (await read.json()) as { added: number; skipped: number }
      setNote({ ok: true, text: `${out.added} added${out.skipped ? ` · ${out.skipped} skipped (no sure answer, not 4 options, or a repeat)` : ''}` })
      router.refresh()
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'That did not work. Try again.' })
    } finally {
      setStep('idle')
    }
  }

  async function clear() {
    if (!window.confirm(`Remove day ${t.dayNumber}'s ${t.spare} spare questions? Questions already in a quick check or an exam stay.`)) return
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
          <button type="button" onClick={clear} disabled={busy} aria-label={`Remove day ${t.dayNumber}'s spare questions`} className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50">
            {step === 'clearing' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
          </button>
        )}
        <input ref={input} type="file" accept="image/*,application/pdf,.docx,.xlsx,.csv" onChange={onPick} className="sr-only" aria-label={`Question bank file for day ${t.dayNumber}`} />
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
