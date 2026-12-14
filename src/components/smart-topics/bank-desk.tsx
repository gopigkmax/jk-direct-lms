'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronDown, FileUp, Library, Loader2, Shuffle, Trash2, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BankListItem, BankOverview, SplitResult } from '@/modules/mentorship/application/use-cases'
import type { ExamPlan, TopicBankSummary } from '@/modules/mentorship/domain/question-split'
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
 * Configure → Question bank. Staff upload ready-made MCQs (PDF, photos, Word, Excel or CSV): one mixed file, or a
 * topic's own. Each upload is read, sorted and translated, waits for approval, and then Split gives every question
 * ONE exam (its 5-day exam, a mega or the final), so nothing repeats. The practice questions printed in the notes
 * are collected here too; the AI's daily quick checks are not part of the bank.
 */
export function BankDesk({ programmeId, overview, noteDays }: { programmeId: string; overview: BankOverview; noteDays: number[] }) {
  const mixed = useBankUpload(programmeId, 'mixed')
  const picker = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const [splitting, setSplitting] = useState(false)
  const [result, setResult] = useState<SplitResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const waiting = overview.pending
  const free = overview.total - overview.used - waiting
  const needed = overview.exams.reduce((n, e) => n + e.need, 0)
  const lacking = overview.topics.filter((t) => t.total + t.waiting > 0 && t.total + t.waiting < t.need)
  const withQuestions = overview.topics.filter((t) => t.total + t.waiting > 0 || t.title)
  const empty = overview.topics.filter((t) => !withQuestions.includes(t))
  const [showEmpty, setShowEmpty] = useState(false)
  const [collecting, setCollecting] = useState<string | null>(null)
  const [collected, setCollected] = useState<{ ok: boolean; text: string } | null>(null)

  /** One day per request, so no request runs for long. */
  async function collect() {
    setCollected(null)
    let added = 0
    const failed: number[] = []
    let stopped: string | null = null
    for (const [i, day] of noteDays.entries()) {
      setCollecting(`Day ${day} notes · ${i + 1} of ${noteDays.length}`)
      try {
        const res = await fetch(`/api/smart-topics/programmes/${programmeId}/days/${day}/practice-questions`, { method: 'POST' })
        if (res.status === 503) {
          stopped = await errorOf(res)
          break
        }
        if (!res.ok) failed.push(day)
        else added += ((await res.json()) as { added: number }).added
      } catch {
        failed.push(day)
      }
    }
    setCollecting(null)
    setCollected(
      stopped
        ? { ok: false, text: stopped }
        : {
            ok: failed.length === 0,
            text: `${added} questions added from the notes${added ? ', waiting for your approval below' : ''}${failed.length ? `. Could not read day ${failed.join(', ')}: press the button to try again` : ''}.`,
          },
    )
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

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-lilac p-5 text-fg sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight">
          You have {overview.total} exam {overview.total === 1 ? 'question' : 'questions'}
        </h2>
        <p className="mt-1 text-sm text-fg-2">Only questions printed in your notes and questions you uploaded. The AI&apos;s daily quiz questions are never counted here.</p>

        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {[
            { n: waiting, label: 'Waiting for your approval', hint: 'Check and approve them below' },
            { n: free, label: 'Approved, not in an exam yet', hint: 'Ready to be placed, or spare' },
            { n: overview.used, label: 'Placed in exams', hint: `All ${overview.exams.length} exams together need ${needed}` },
          ].map((c) => (
            <div key={c.label} className="rounded-2xl bg-surface/70 px-3.5 py-3">
              <p className="st-num text-2xl leading-none font-semibold">{c.n}</p>
              <p className="mt-1.5 text-[13px] font-bold">{c.label}</p>
              <p className="mt-0.5 text-xs text-fg-2">{c.hint}</p>
            </div>
          ))}
        </div>

        {overview.toSplit > 0 && (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button type="button" onClick={split} disabled={splitting} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#f2b705] px-5 text-sm font-semibold text-[#14153b] transition hover:bg-[#ffc81f] disabled:opacity-50">
              {splitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Shuffle className="size-4" aria-hidden />}
              {splitting ? 'Placing…' : `Put ${overview.toSplit} questions into exams`}
            </button>
            <p className="text-xs text-fg-2">Each goes into one exam of its own topic, never into two exams.</p>
          </div>
        )}

        {result && (
          <p role="status" className="mt-4 rounded-xl bg-emerald-400/15 px-3 py-2 text-sm font-semibold text-fg">
            {result.assigned} questions placed in {result.exams} {result.exams === 1 ? 'exam' : 'exams'}.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-400/15 px-3 py-2 text-sm font-semibold text-red-700">
            {error}
          </p>
        )}
        {lacking.length > 0 && (
          <div className="mt-4 rounded-2xl bg-[#FFF6D6] px-3.5 py-3 text-[#6b4d00]">
            <p className="flex items-center gap-2 text-sm font-bold">
              <TriangleAlert className="size-4 shrink-0" aria-hidden /> {lacking.length} {lacking.length === 1 ? 'topic needs' : 'topics need'} more questions for the exams
            </p>
            <p className="mt-1 text-xs">The daily quiz is not affected: the AI fills it. Its questions can&apos;t be used in exams, so upload more here.</p>
            <ul className="mt-1.5 space-y-0.5 text-[13px] font-semibold">
              {lacking.map((t) => (
                <li key={t.dayNumber}>
                  Day {t.dayNumber}
                  {t.title ? ` · ${t.title}` : ''}: has {t.total + t.waiting}, needs {t.need} ({t.need - t.total - t.waiting} more)
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-3xl bg-surface p-4 shadow-soft sm:p-5">
        {noteDays.length > 0 && (
          <div className="flex flex-col gap-3 rounded-2xl bg-canvas p-4 sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-sm text-fg-2">
              <span className="font-semibold text-fg">Questions printed in the notes.</span> {noteDays.length} {noteDays.length === 1 ? 'day has' : 'days have'} notes not collected yet.
            </p>
            <button type="button" onClick={collect} disabled={collecting !== null} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-night px-4 text-[13px] font-bold text-on-night disabled:opacity-50">
              {collecting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Library className="size-4" aria-hidden />}
              Collect from notes
            </button>
          </div>
        )}
        {collecting && (
          <p role="status" className="text-sm font-semibold text-fg-2">
            {collecting}. Keep this page open.
          </p>
        )}
        {collected && (
          <p role={collected.ok ? 'status' : 'alert'} className={cn('text-sm font-semibold', collected.ok ? 'text-emerald-700' : 'text-red-600')}>
            {collected.text}
          </p>
        )}
        <input ref={picker} type="file" multiple accept={ACCEPT} className="sr-only" aria-label="Upload a mixed question file" onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void mixed.upload(f) }} />
        <button
          type="button"
          disabled={mixed.busy}
          onClick={() => picker.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); if (!mixed.busy) void mixed.upload(Array.from(e.dataTransfer.files)) }}
          className="flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-border px-4 py-5 text-center transition hover:border-[var(--pc-em)] hover:bg-canvas disabled:opacity-60"
        >
          {mixed.busy ? <Loader2 className="size-6 animate-spin text-[color:var(--pc-em)]" aria-hidden /> : <FileUp className="size-6 text-[color:var(--pc-em)]" aria-hidden />}
          <span className="text-sm font-semibold">{mixed.step === 'uploading' ? 'Uploading…' : mixed.step === 'reading' ? 'Reading the questions…' : 'Upload a mixed question file'}</span>
          <span className="text-xs text-fg-2">Questions from any topics together. AI sorts them into topics and adds Malayalam.</span>
        </button>
        {mixed.note && (
          <p role={mixed.note.ok ? 'status' : 'alert'} className={cn('text-sm font-semibold', mixed.note.ok ? 'text-emerald-700' : 'text-red-600')}>
            {mixed.note.text}
          </p>
        )}
        <QuestionReview
          reloadKey={overview.pending}
          programmeId={programmeId}
          scope={{ kind: 'bank' }}
          topics={overview.topics.filter((t) => t.title).map((t) => ({ dayNumber: t.dayNumber, title: t.title as string }))}
          onChanged={() => router.refresh()}
          autoPrepare
        />
      </section>

      <section>
        <h3 className="mb-1 text-base font-bold tracking-tight">Exams</h3>
        <p className="mb-2 text-sm text-fg-2">A 5-day exam has 25 questions: 5 from each of its 5 topics. Each mega exam and the final has 100. Open one to see its questions.</p>
        <ul className="sticker-flat divide-y divide-border px-2">
          {overview.exams.map((e) => (
            <ExamRow key={e.dayNumber} exam={e} topics={overview.topics} questions={overview.questions} />
          ))}
        </ul>
      </section>

      <section>
        <h3 className="mb-1 text-base font-bold tracking-tight">Topics</h3>
        <p className="mb-2 text-sm text-fg-2">Each day is one topic. Open one to read its questions, or upload more for it.</p>
        <ul className="sticker-flat divide-y divide-border px-2">
          {(showEmpty || withQuestions.length === 0 ? overview.topics : withQuestions).map((t) => (
            <TopicRow key={t.dayNumber} programmeId={programmeId} topic={t} questions={overview.questions.filter((q) => q.dayNumber === t.dayNumber)} />
          ))}
        </ul>
        {withQuestions.length > 0 && empty.length > 0 && (
          <button type="button" onClick={() => setShowEmpty((v) => !v)} className="mt-2 h-9 rounded-full px-3 text-[13px] font-bold text-fg-2 hover:bg-canvas hover:text-fg">
            {showEmpty ? 'Hide days with nothing yet' : `Show the other ${empty.length} days (nothing yet)`}
          </button>
        )}
      </section>
    </div>
  )
}

const EXAM_NAME = (e: ExamPlan) => (e.kind === 'final' ? 'Final mega exam' : e.kind === 'mega' ? `Day ${e.dayNumber} mega exam` : `Day ${e.dayNumber} exam`)

/** One question as a line: what is asked, the right answer, and where it is. */
function QuestionLine({ q, where }: { q: BankListItem; where?: boolean }) {
  return (
    <li className="py-1.5">
      <p className="text-[13px] leading-snug font-semibold">{q.text}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Answer: <span className="font-semibold text-foreground">{q.answer}</span>
        {where && ` · ${q.waiting ? 'Waiting for approval' : q.exam ? `In the day ${q.exam} exam` : 'Approved, not in an exam yet'}`}
      </p>
    </li>
  )
}

/** One exam: how full it is, and topic by topic what is in it. */
function ExamRow({ exam: e, topics, questions }: { exam: ExamPlan; topics: BankOverview['topics']; questions: BankListItem[] }) {
  const [open, setOpen] = useState(false)
  const short = e.need - e.placed - e.ready
  const full = e.placed >= e.need

  return (
    <li className="px-2 py-2.5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-9 w-full items-center gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            {EXAM_NAME(e)} <span className="font-medium text-muted-foreground">· days {e.coversFrom}–{e.coversTo} · {e.need} questions</span>
          </span>
          <span className={cn('mt-0.5 block text-xs font-semibold', full ? 'text-emerald-700' : e.placed + e.ready > 0 ? 'text-[#9a6b00]' : 'text-muted-foreground')}>
            {full
              ? 'Full'
              : e.placed + e.ready === 0
                ? 'No questions yet'
                : `${e.placed} of ${e.need} placed${e.ready ? ` · ${e.ready} ready to place` : ''}${short > 0 ? ` · ${short} missing` : ''}`}
            {e.locked && ' · students have sat it'}
          </span>
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ul className="mt-2 space-y-2">
          {e.topics.map((t) => {
            const mine = questions.filter((q) => q.dayNumber === t.dayNumber && q.exam === e.dayNumber)
            const missing = t.need - t.placed - t.ready
            return (
              <li key={t.dayNumber} className="rounded-xl bg-canvas px-3 py-2">
                <p className="text-[13px] font-bold">
                  Day {t.dayNumber}
                  {topics[t.dayNumber - 1]?.title ? ` · ${topics[t.dayNumber - 1].title}` : ''}
                </p>
                <p className="text-xs text-muted-foreground">
                  Needs {t.need} · {t.placed} placed{t.ready ? ` · ${t.ready} ready to place` : ''}
                  {missing > 0 && <span className="font-semibold text-[#9a6b00]"> · {missing} missing</span>}
                </p>
                {mine.length > 0 && <ol className="mt-1 divide-y divide-border">{mine.map((q) => <QuestionLine key={q.id} q={q} />)}</ol>}
              </li>
            )
          })}
        </ul>
      )}
    </li>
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

function TopicRow({ programmeId, topic: t, questions }: { programmeId: string; topic: BankOverview['topics'][number]; questions: BankListItem[] }) {
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { step, busy, note, upload, clear } = useBankUpload(programmeId, t.dayNumber)
  const has = t.total + t.waiting
  const short = has > 0 && has < t.need

  return (
    <li className="px-2 py-3">
      <div className="flex items-center gap-3">
        <span className={cn('st-num flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold', has === 0 ? 'bg-[#F0F1F7] text-[#5d6180]' : short ? 'bg-[#FFF6D6] text-[#6b4d00]' : 'bg-[#5B6BC0] text-white')}>{t.dayNumber}</span>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} disabled={has === 0} className="min-h-9 min-w-0 flex-1 text-left">
          <span className="block truncate text-sm font-semibold">{t.title ?? `Day ${t.dayNumber}`}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {has === 0 ? (
              'No questions yet'
            ) : (
              <>
                <span className="font-bold text-foreground">{has} questions</span> · needs {t.need}
                {short ? <span className="font-semibold text-[#9a6b00]"> · {t.need - has} more needed</span> : <span className="font-semibold text-emerald-700"> · enough</span>}
                {t.waiting > 0 && ` · ${t.waiting} waiting for approval`}
                {t.repeats > 0 && ` · ${t.repeats} repeat${t.repeats === 1 ? 's' : ''} left out`}
              </>
            )}
          </span>
        </button>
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
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-night px-3.5 text-[13px] font-bold text-on-night transition hover:opacity-90 disabled:opacity-60"
        >
          {step === 'uploading' || step === 'reading' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}
          <span className="hidden sm:inline">{step === 'uploading' ? 'Uploading…' : step === 'reading' ? 'Reading…' : 'Upload'}</span>
        </button>
      </div>
      {open && <ol className="mt-2 divide-y divide-border pl-12">{questions.map((q) => <QuestionLine key={q.id} q={q} where />)}</ol>}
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
        {t.repeats > 0 && <p className="text-xs font-semibold text-[#5f6178]">{t.repeats} question{t.repeats === 1 ? ' repeats' : 's repeat'} another one already in the bank, so {t.repeats === 1 ? 'it is' : 'they are'} never put in an exam.</p>}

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
