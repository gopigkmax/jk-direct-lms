'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FileUp, Library, Loader2, Shuffle, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BankListItem, BankOverview, SplitResult } from '@/modules/mentorship/application/use-cases'
import type { TopicBankSummary } from '@/modules/mentorship/domain/question-split'
import { QuestionReview } from './question-review'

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
 * Configure → Questions: numbers first. Boxes for what is in the bank and what waits (notes and uploads
 * together), one Split button, and a block per exam showing how full it is. The AI's daily-quiz questions come
 * in only where a topic has too few of its own.
 */
export function BankDesk({ programmeId, overview, noteDays }: { programmeId: string; overview: BankOverview; noteDays: number[] }) {
  const mixed = useBankUpload(programmeId, 'mixed')
  const picker = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const [splitting, setSplitting] = useState(false)
  const [result, setResult] = useState<SplitResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openExam, setOpenExam] = useState<number | null>(null)
  const [showEmpty, setShowEmpty] = useState(false)
  const [collecting, setCollecting] = useState<string | null>(null)
  const [collected, setCollected] = useState<{ added: number; failed: string[] } | null>(null)

  const needed = overview.exams.reduce((n, e) => n + e.need, 0)
  const filled = overview.exams.reduce((n, e) => n + e.placed, 0)
  const withQuestions = overview.topics.filter((t) => t.total + t.waiting > 0)
  const exam = overview.exams.find((e) => e.dayNumber === openExam)

  /** One day per request, so no request runs for long. */
  async function collect() {
    setCollected(null)
    let added = 0
    const failed: string[] = []
    for (const [i, day] of noteDays.entries()) {
      setCollecting(`Day ${day} · ${i + 1}/${noteDays.length}`)
      try {
        const res = await fetch(`/api/smart-topics/programmes/${programmeId}/days/${day}/practice-questions`, { method: 'POST' })
        if (res.ok) added += ((await res.json()) as { added: number }).added
        else {
          failed.push(`Day ${day}: ${await errorOf(res)}`)
          if (res.status === 503) break
        }
      } catch {
        failed.push(`Day ${day}: no answer from the server`)
      }
    }
    setCollecting(null)
    setCollected({ added, failed })
    router.refresh()
  }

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

  const action = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-[13px] font-bold transition hover:opacity-90 disabled:opacity-50'

  return (
    <div className="space-y-7">
      <section className="space-y-3">
        <QuestionReview
          reloadKey={overview.pending}
          programmeId={programmeId}
          scope={{ kind: 'bank' }}
          topics={overview.topics.filter((t) => t.title).map((t) => ({ dayNumber: t.dayNumber, title: t.title as string }))}
          onChanged={() => router.refresh()}
          autoPrepare
          summary={{ total: overview.total, topics: overview.topicsWithBank, waiting: overview.pending, ready: overview.ready, toSort: overview.toSort }}
        />

        <input ref={picker} type="file" multiple accept={ACCEPT} className="sr-only" aria-label="Upload a mixed question file" onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void mixed.upload(f) }} />
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={mixed.busy}
            onClick={() => picker.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (!mixed.busy) void mixed.upload(Array.from(e.dataTransfer.files)) }}
            className={cn(action, 'border-2 border-dashed border-border bg-surface')}
          >
            {mixed.busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}
            {mixed.step === 'uploading' ? 'Uploading…' : mixed.step === 'reading' ? 'Reading…' : 'Upload questions'}
          </button>
          {noteDays.length > 0 && (
            <button type="button" onClick={collect} disabled={collecting !== null} className={cn(action, 'bg-night text-on-night')}>
              {collecting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Library className="size-4" aria-hidden />}
              {collecting ?? `Collect from notes (${noteDays.length} ${noteDays.length === 1 ? 'day' : 'days'})`}
            </button>
          )}
        </div>
        {mixed.note && (
          <p role={mixed.note.ok ? 'status' : 'alert'} className={cn('text-sm font-semibold', mixed.note.ok ? 'text-emerald-700' : 'text-red-600')}>
            {mixed.note.text}
          </p>
        )}
        {collected && (
          <div role="status" className="text-sm font-semibold">
            <p className="text-emerald-700">{collected.added} added from notes.</p>
            {collected.failed.map((f) => (
              <p key={f} className="text-red-600">{f}</p>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold tracking-tight">Exams</h3>
            <p className="text-sm font-semibold text-fg-2">
              <span className="st-num">{filled}/{needed}</span> questions filled
              {overview.toSplit > 0 && ` · ${overview.toSplit} ready`}
              {overview.fillable > 0 && ` · ${overview.fillable} from AI for short topics`}
            </p>
          </div>
          <button type="button" onClick={split} disabled={splitting || overview.toSplit + overview.fillable === 0} className={cn(action, 'bg-[#f2b705] text-[#14153b]')}>
            {splitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Shuffle className="size-4" aria-hidden />}
            {splitting ? 'Splitting…' : overview.toSplit + overview.fillable > 0 ? 'Split into exams' : 'Nothing to split'}
          </button>
        </div>
        {result && (
          <p role="status" className="text-sm font-semibold text-emerald-700">
            {result.assigned} placed in {result.exams} {result.exams === 1 ? 'exam' : 'exams'}.
            {result.aiUsed > 0 && ` ${result.aiUsed} from AI.`}
            {result.aiWaiting > 0 && ` ${result.aiWaiting} AI questions to approve above, then split again.`}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-red-600">
            {error}
          </p>
        )}

        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {overview.exams.map((e) => {
            const full = e.placed >= e.need
            const done = e.topics.filter((t) => t.placed >= t.need).length
            return (
              <li key={e.dayNumber}>
                <button
                  type="button"
                  onClick={() => setOpenExam(openExam === e.dayNumber ? null : e.dayNumber)}
                  aria-expanded={openExam === e.dayNumber}
                  className={cn(
                    'flex h-full w-full flex-col items-start gap-1 rounded-2xl border-2 p-2.5 text-left shadow-soft',
                    full ? 'border-emerald-600 bg-emerald-50 text-emerald-950' : e.placed > 0 ? 'border-[#f2b705] bg-surface' : 'border-transparent bg-surface',
                    openExam === e.dayNumber && 'ring-2 ring-[#5B6BC0]',
                  )}
                >
                  <span className="text-xs font-bold">
                    Day {e.dayNumber}
                    {e.kind !== 'window' && <span className="ml-1 rounded-full bg-night px-1.5 py-0.5 text-[10px] text-on-night">{e.kind === 'final' ? 'Final' : 'Mega'}</span>}
                  </span>
                  <span className="st-num text-xl leading-none font-semibold">
                    {e.placed}
                    <span className="text-xs opacity-60">/{e.need}</span>
                  </span>
                  <span className="block h-1.5 w-full overflow-hidden rounded-full bg-border">
                    <span className={cn('block h-full rounded-full', full ? 'bg-emerald-600' : 'bg-[#f2b705]')} style={{ width: `${Math.round((e.placed / e.need) * 100)}%` }} />
                  </span>
                  <span className="text-[11px] font-semibold opacity-70">
                    {done}/{e.topics.length} topics
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        {exam && (
          <div className="rounded-3xl bg-surface p-3.5 shadow-soft">
            <h4 className="text-sm font-bold">
              Day {exam.dayNumber} exam · <span className="st-num">{exam.placed}/{exam.need}</span>
              {exam.locked && <span className="font-semibold text-fg-2"> · already taken</span>}
            </h4>
            <ul className="mt-1 grid gap-x-5 sm:grid-cols-2">
              {exam.topics.map((t) => (
                <li key={t.dayNumber} className="flex items-center gap-2 border-b border-border py-1.5 text-[13px]">
                  <span className="min-w-0 flex-1 truncate font-semibold">
                    {t.dayNumber}. {overview.topics[t.dayNumber - 1]?.title ?? 'Day ' + t.dayNumber}
                  </span>
                  <span className={cn('st-num shrink-0 rounded-full px-2 py-0.5 text-xs font-bold', t.placed >= t.need ? 'bg-emerald-600 text-white' : t.placed > 0 ? 'bg-[#f2b705] text-[#14153b]' : 'bg-canvas text-fg-2')}>
                    {t.placed}/{t.need}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-base font-bold tracking-tight">Topics</h3>
        <ul className="sticker-flat divide-y divide-border px-2">
          {(showEmpty || withQuestions.length === 0 ? overview.topics : withQuestions).map((t) => (
            <TopicRow
              key={t.dayNumber}
              programmeId={programmeId}
              topic={t}
              questions={overview.questions.filter((q) => q.dayNumber === t.dayNumber)}
              exams={overview.exams.flatMap((e) => e.topics.filter((x) => x.dayNumber === t.dayNumber && x.placed > 0).map((x) => ({ day: e.dayNumber, n: x.placed })))}
            />
          ))}
        </ul>
        {withQuestions.length > 0 && withQuestions.length < overview.topics.length && (
          <button type="button" onClick={() => setShowEmpty((v) => !v)} className="mt-2 h-9 rounded-full px-3 text-[13px] font-bold text-fg-2 hover:bg-canvas hover:text-fg">
            {showEmpty ? 'Hide empty days' : `+ ${overview.topics.length - withQuestions.length} empty days`}
          </button>
        )}
      </section>
    </div>
  )
}

/** Uploading a topic's question-bank files (one after another) and clearing its spares. */
function useBankUpload(programmeId: string, dayNumber: number | 'mixed') {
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
      setNote({ ok: true, text: `${added} added, waiting for your approval ${dayNumber === 'mixed' ? 'below' : 'on the Questions tab'}${skipped ? ` · ${skipped} skipped (no sure answer, not 4 options, or a repeat)` : ''}` })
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

/** One topic in numbers: how many it has of what its exams need, and where they went. Opens to its questions. */
function TopicRow({ programmeId, topic: t, questions, exams }: { programmeId: string; topic: BankOverview['topics'][number]; questions: BankListItem[]; exams: { day: number; n: number }[] }) {
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { step, busy, note, upload, clear } = useBankUpload(programmeId, t.dayNumber)
  const has = t.total + t.waiting

  return (
    <li className="px-1 py-2.5">
      <div className="flex items-center gap-2.5">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} disabled={has === 0} className="min-h-9 min-w-0 flex-1 text-left">
          <span className="block truncate text-sm font-semibold">
            {t.dayNumber}. {t.title ?? `Day ${t.dayNumber}`}
          </span>
          {exams.length > 0 && (
            <span className="mt-1 flex flex-wrap gap-1">
              {exams.map((e) => (
                <span key={e.day} className="st-num rounded-full bg-canvas px-2 py-0.5 text-[11px] font-bold text-fg-2">
                  Day {e.day}: {e.n}
                </span>
              ))}
            </span>
          )}
        </button>
        <span className={cn('st-num shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', has >= t.need ? 'bg-emerald-600 text-white' : has > 0 ? 'bg-[#f2b705] text-[#14153b]' : 'bg-canvas text-fg-2')} title={`${has} questions, ${t.need} needed`}>
          {has >= t.need ? `${has} ✓` : `${has}/${t.need}`}
        </span>
        <input ref={input} type="file" multiple accept={ACCEPT} onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void upload(f) }} className="sr-only" aria-label={`Question bank file for day ${t.dayNumber}`} />
        <button type="button" disabled={busy} onClick={() => input.current?.click()} aria-label={`Upload questions for day ${t.dayNumber}`} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-night text-on-night disabled:opacity-60">
          {step === 'uploading' || step === 'reading' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}
        </button>
      </div>
      {open && (
        <>
          <ol className="mt-2 divide-y divide-border">
            {questions.map((q) => (
              <li key={q.id} className="py-1.5">
                <p className="text-[13px] leading-snug font-semibold">{q.text}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{q.answer}</span> · {q.waiting ? 'Waiting' : q.exam ? `Day ${q.exam} exam` : 'Spare'}
                </p>
              </li>
            ))}
          </ol>
          {t.spare > 0 && (
            <button type="button" onClick={() => clear(t.spare)} disabled={busy} className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-fg-2 hover:bg-red-50 hover:text-red-600 disabled:opacity-50">
              {step === 'clearing' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />} Remove {t.spare} spare
            </button>
          )}
        </>
      )}
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={cn('mt-1.5 text-xs font-semibold', note.ok ? 'text-emerald-700' : 'text-red-600')}>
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
    <section className="overflow-hidden rounded-3xl bg-surface shadow-soft">
      <header className="flex items-center gap-2.5 border-b border-[#EEF0F5] bg-[#F7F8FB] px-4 py-2.5">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-night text-on-night">
          <Library className="size-3.5" aria-hidden />
        </span>
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">Question bank</h3>
        <Link href={`/smart-topics/${programmeId}/configure?tab=bank`} className="text-xs font-bold text-[#5B6BC0] hover:underline">
          See the exams
        </Link>
      </header>
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-3 gap-2">
          {[
            { n: t.total, label: 'Approved', tone: t.total === 0 ? 'bg-[#F7F8FB] text-[#5f6178]' : short ? 'bg-[#FFF6D6] text-[#6b4d00]' : 'bg-[#5B6BC0] text-white' },
            { n: t.exams, label: 'In exams', tone: 'bg-[#EEF0F8] text-[#3c4a9e]' },
            { n: t.spare, label: 'Not in an exam', tone: 'bg-[#F7F8FB] text-[#14153b]' },
          ].map((c) => (
            <div key={c.label} className={cn('rounded-xl px-3 py-2', c.tone)}>
              <p className="st-num text-lg leading-none font-semibold">{c.n}</p>
              <p className="mt-1 text-[11px] font-bold">{c.label}</p>
            </div>
          ))}
        </div>
        {short && <p className="text-xs font-semibold text-[#9a6b00]">This topic needs {t.need} to fill every exam.</p>}
        {t.waiting > 0 && <p className="text-xs font-semibold text-[#5f6178]">{t.waiting} more waiting for approval on the Questions tab.</p>}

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
          <span className="text-sm font-semibold">{step === 'uploading' ? 'Uploading…' : step === 'reading' ? 'Reading the questions…' : t.total ? 'Add more questions to this topic' : "Upload this topic's questions"}</span>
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
