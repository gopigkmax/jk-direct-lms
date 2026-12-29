'use client'

import { Select } from '@/components/ui/select'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Check, Languages, Loader2, Pencil, Trash2, TriangleAlert, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { QuestionScope, ReviewItem } from '@/modules/mentorship/application/question-language'

const LETTERS = ['A', 'B', 'C', 'D']
const field = 'w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:border-[var(--pc-em)] focus:outline-none'

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(res.status === 503 ? 'AI is not set up yet.' : (data.error ?? 'That did not work. Try again.'))
  return data
}

function StopButton({ onStop }: { onStop: () => void }) {
  return (
    <button type="button" onClick={onStop} className="inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-bold text-fg">
      Stop
    </button>
  )
}

const send = <T,>(url: string, method: string, body: unknown) =>
  call<T>(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

/**
 * Staff read every question in English and Malayalam, fix what is wrong and approve it. Students see the
 * Malayalam only once it is approved; a fresh bank upload is used in no exam until then either.
 */
export function QuestionReview({
  programmeId,
  scope,
  topics = [],
  onChanged,
  autoPrepare = false,
  reloadKey = 0,
  summary,
}: {
  programmeId: string
  scope: QuestionScope
  /** Bank only: the topics a question can be filed under. */
  topics?: { dayNumber: number; title: string }[]
  onChanged?: () => void
  /** Translate whatever is waiting as soon as the list opens. */
  autoPrepare?: boolean
  /** Changes when more questions arrive, so the list is read again. */
  reloadKey?: number
  /** Bank only: show number boxes instead of the list, which opens from a box. Counts until the list is read. */
  summary?: {
    total: number
    topics: number
    waiting: number
    ready: number
    toSort: number
  }
}) {
  const base = `/api/smart-topics/programmes/${programmeId}/question-language`
  const kind = scope.kind
  const ref = scope.kind === 'exam' ? scope.examId : scope.kind === 'day' ? String(scope.dayNumber) : ''
  const [items, setItems] = useState<ReviewItem[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  // One translation loop at a time: a second upload is picked up by the one already running.
  const running = useRef(false)
  // Set by the Stop button: the loop finishes the round in flight, then leaves the rest untouched.
  const stopping = useRef(false)
  const [open, setOpen] = useState<'ready' | 'look' | null>(null)

  const load = useCallback(async () => {
    const out = await call<{ items: ReviewItem[] }>(`${base}?kind=${kind}&ref=${encodeURIComponent(ref)}`)
    setItems(out.items)
    return out.items
  }, [base, kind, ref])

  const fail = (err: unknown) =>
    setMessage({
      ok: false,
      text: err instanceof Error ? err.message : 'That did not work. Try again.',
    })

  /** A few questions per request, until none is left or a round gets nowhere. */
  const translate = useCallback(async () => {
    if (running.current) return
    running.current = true
    stopping.current = false
    setMessage(null)
    let done = 0
    let failures = 0
    try {
      for (;;) {
        if (stopping.current) {
          setMessage({ ok: true, text: `Stopped · ${done} done. The rest are left as they were.` })
          break
        }
        setBusy(`Sorting and translating${done ? ` · ${done} done` : ''}…`)
        let out: { translated: number; remaining: number }
        try {
          out = await send<{ translated: number; remaining: number }>(base, 'POST', { kind, ref, action: 'prepare' })
          failures = 0
        } catch (err) {
          // A long paper can outrun the AI's per-minute limit: wait and carry on where it stopped.
          if (++failures > 3) throw err
          setBusy(`The AI is busy · ${done} done · trying again in a moment…`)
          for (let s = 0; s < 30 && !stopping.current; s++) await new Promise((resolve) => setTimeout(resolve, 1000))
          continue
        }
        done += out.translated
        await load()
        if (out.remaining <= 0 || out.translated === 0) {
          if (out.remaining > 0)
            setMessage({
              ok: false,
              text: `${out.remaining} could not be translated. Press Translate to try again.`,
            })
          break
        }
      }
    } catch (err) {
      fail(err)
    } finally {
      running.current = false
      setBusy(null)
    }
  }, [base, kind, ref, load])

  useEffect(() => {
    call<{ items: ReviewItem[] }>(`${base}?kind=${kind}&ref=${encodeURIComponent(ref)}`)
      .then(({ items: list }) => {
        setItems(list)
        if (autoPrepare && list.some((q) => !q.textMl && !q.mlNote)) void translate()
      })
      .catch(fail)
  }, [base, kind, ref, translate, autoPrepare, reloadKey])

  async function approveAll() {
    setBusy('Approving…')
    setMessage(null)
    try {
      const out = await send<{ approved: number; left: number }>(base, 'POST', {
        kind,
        ref,
        action: 'approve-all',
      })
      setMessage({
        ok: true,
        text: `${out.approved} approved${out.left ? ` · ${out.left} left to check one by one` : ''}`,
      })
      await load()
      onChanged?.()
    } catch (err) {
      fail(err)
    } finally {
      setBusy(null)
    }
  }

  if (summary) {
    const isReady = (q: ReviewItem) => Boolean(q.textMl) && !q.mlNote && q.dayNumber !== null
    const isUnsorted = (q: ReviewItem) => !q.textMl && !q.mlNote
    const waiting = items ? items.length : summary.waiting
    const ready = items ? items.filter(isReady).length : summary.ready
    const toSort = items ? items.filter(isUnsorted).length : summary.toSort
    const look = waiting - ready - toSort
    const listed = (items ?? []).filter((q) => (open === 'ready' ? isReady(q) : !isReady(q) && !isUnsorted(q))).sort((a, b) => (a.dayNumber ?? 0) - (b.dayNumber ?? 0))
    const retry = (items ?? []).some((q) => !q.textMl && q.mlNote)
    const small = 'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold disabled:opacity-40'
    const row = (n: number, label: string, action?: React.ReactNode) =>
      n > 0 && (
        <div className="flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-soft">
          <p className="st-num w-12 shrink-0 text-center text-2xl leading-none font-semibold">{n}</p>
          <p className="min-w-0 flex-1 text-[13px] leading-tight font-bold">{label}</p>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )
    return (
      <div className="space-y-3">
        <p className="px-1 text-[13px] font-semibold text-fg-2">
          <b className="text-fg">{summary.total}</b> questions · <b className="text-fg">{summary.topics}/90</b> topics covered · <b className="text-fg">{summary.total - waiting}</b> approved
        </p>
        <div className="space-y-2">
          {row(
            ready,
            'Ready to approve',
            ready > 0 && (
              <div className="flex gap-1.5">
                <button type="button" onClick={approveAll} disabled={busy !== null} className={cn(small, 'bg-[var(--pc-em)] text-white')}>
                  <Check className="size-3.5" aria-hidden /> Approve
                </button>
                <button type="button" onClick={() => setOpen(open === 'ready' ? null : 'ready')} aria-expanded={open === 'ready'} className={cn(small, 'border border-border')}>
                  {open === 'ready' ? 'Hide' : 'View'}
                </button>
              </div>
            ),
          )}
          {row(
            toSort,
            'To sort and translate',
            toSort > 0 && (
              <button type="button" onClick={translate} disabled={busy !== null} className={cn(small, 'bg-night text-on-night')}>
                <Languages className="size-3.5" aria-hidden /> Start
              </button>
            ),
          )}
          {row(
            look,
            'Need a look',
            look > 0 && (
              <button type="button" onClick={() => setOpen(open === 'look' ? null : 'look')} aria-expanded={open === 'look'} className={cn(small, 'bg-[#f2b705] text-[#14153b]')}>
                {open === 'look' ? 'Hide' : 'Check'}
              </button>
            ),
          )}
        </div>
        {busy && (
          <p role="status" className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg-2">
            <Loader2 className="size-4 animate-spin" aria-hidden /> {busy} Keep this page open.
            {running.current && <StopButton onStop={() => { stopping.current = true; setBusy('Stopping…') }} />}
          </p>
        )}
        {message && (
          <p role={message.ok ? 'status' : 'alert'} className={cn('text-sm font-semibold', message.ok ? 'text-emerald-700' : 'text-red-600')}>
            {message.text}
          </p>
        )}
        {open && items && (
          <div className="space-y-2 rounded-3xl bg-surface p-3 shadow-soft">
            {open === 'look' && retry && (
              <button type="button" onClick={translate} disabled={busy !== null} className={cn(small, 'bg-night text-on-night')}>
                <Languages className="size-3.5" aria-hidden /> Translate the failed ones again
              </button>
            )}
            <ol className="space-y-2">
              {listed.map((q, i) => (
                <ReviewCard
                  key={`${q.id}-${q.textMl ?? ''}-${q.approved}-${q.dayNumber}`}
                  n={i + 1}
                  q={q}
                  bank
                  topics={topics}
                  locked={busy !== null}
                  onSave={async (patch) => {
                    await send(base, 'PATCH', {
                      kind,
                      ref,
                      id: q.id,
                      ...patch,
                    })
                    await load()
                    onChanged?.()
                  }}
                  onRemove={async () => {
                    await call(`${base}?question=${q.id}`, {
                      method: 'DELETE',
                    })
                    await load()
                    onChanged?.()
                  }}
                />
              ))}
            </ol>
          </div>
        )}
      </div>
    )
  }

  if (items === null) {
    if (message)
      return (
        <p role="alert" className="text-sm font-semibold text-red-600">
          {message.text}
        </p>
      )
    return (
      <p className="flex items-center gap-2 text-sm text-fg-2">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading questions…
      </p>
    )
  }
  if (items.length === 0) return kind === 'bank' ? null : <p className="text-sm text-fg-2">No questions here yet.</p>

  const approved = items.filter((q) => q.approved).length
  const ready = items.filter((q) => !q.approved && q.textMl && !q.mlNote && (kind !== 'bank' || q.dayNumber !== null)).length
  const untranslated = items.filter((q) => !q.textMl).length
  // Grouped by topic in the bank (unsorted first, since those need a person).
  const shown = kind === 'bank' ? [...items].sort((a, b) => (a.dayNumber ?? 0) - (b.dayNumber ?? 0)) : items

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-sm font-bold">{kind === 'bank' ? `${items.length} waiting for approval` : `${approved} of ${items.length} approved in Malayalam`}</p>
        {untranslated > 0 && (
          <button
            type="button"
            onClick={translate}
            disabled={busy !== null}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-night px-4 text-[13px] font-bold text-on-night disabled:opacity-50"
          >
            <Languages className="size-4" aria-hidden /> Translate {untranslated}
          </button>
        )}
        {ready > 0 && (
          <button
            type="button"
            onClick={approveAll}
            disabled={busy !== null}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--pc-em)] px-4 text-[13px] font-bold text-white disabled:opacity-50"
          >
            <Check className="size-4" aria-hidden /> Approve {ready} ready
          </button>
        )}
      </div>
      {busy && (
        <p role="status" className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg-2">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {busy} Keep this page open.
          {running.current && <StopButton onStop={() => { stopping.current = true; setBusy('Stopping…') }} />}
        </p>
      )}
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={cn('text-sm font-semibold', message.ok ? 'text-emerald-700' : 'text-red-600')}>
          {message.text}
        </p>
      )}
      <ol className="space-y-2">
        {shown.map((q, i) => (
          // A fresh translation or approval from the server resets the card's draft.
          <Fragment key={`${q.id}-${q.textMl ?? ''}-${q.approved}-${q.dayNumber}`}>
            {kind === 'bank' && (i === 0 || shown[i - 1].dayNumber !== q.dayNumber) && (
              <li className="pt-2 text-sm font-bold">
                {q.dayNumber === null ? 'Not sorted into a topic yet' : `Day ${q.dayNumber} · ${topics.find((t) => t.dayNumber === q.dayNumber)?.title ?? 'No topic name'}`}
                <span className="ml-2 font-semibold text-fg-2">{shown.filter((x) => x.dayNumber === q.dayNumber).length}</span>
              </li>
            )}
            <ReviewCard
              n={i + 1}
              q={q}
              bank={kind === 'bank'}
              topics={topics}
              locked={busy !== null}
              onSave={async (patch) => {
                await send(base, 'PATCH', { kind, ref, id: q.id, ...patch })
                await load()
                onChanged?.()
              }}
              onRemove={async () => {
                await call(`${base}?question=${q.id}`, { method: 'DELETE' })
                await load()
                onChanged?.()
              }}
            />
          </Fragment>
        ))}
      </ol>
    </div>
  )
}

/** One question: closed it shows both languages; open, both are editable side by side. */
function ReviewCard({
  n,
  q,
  bank,
  topics,
  locked,
  onSave,
  onRemove,
}: {
  n: number
  q: ReviewItem
  bank: boolean
  topics: { dayNumber: number; title: string }[]
  locked: boolean
  onSave: (patch: Record<string, unknown>) => Promise<void>
  onRemove: () => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(q.text)
  const [options, setOptions] = useState(q.options)
  const [correct, setCorrect] = useState(q.correctIndex)
  const [textMl, setTextMl] = useState(q.textMl ?? '')
  const [optionsMl, setOptionsMl] = useState(() => q.options.map((_, i) => q.optionsMl?.[i] ?? ''))
  const [why, setWhy] = useState(q.explanation ?? '')
  const [whyMl, setWhyMl] = useState(q.explanationMl ?? '')
  const [day, setDay] = useState(q.dayNumber)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(work: () => Promise<void>) {
    setSaving(true)
    setError(null)
    try {
      await work()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.')
    } finally {
      setSaving(false)
    }
  }
  const save = (approve: boolean) =>
    run(() =>
      onSave({
        text,
        options,
        correctIndex: correct,
        explanation: why || null,
        textMl,
        optionsMl,
        explanationMl: whyMl || null,
        ...(bank ? { dayNumber: day } : {}),
        approve,
      }),
    )

  const sides = [
    {
      lang: 'English',
      code: 'en',
      value: text,
      set: setText,
      opts: options,
      setOpts: setOptions,
      why,
      setWhy,
    },
    {
      lang: 'Malayalam',
      code: 'ml',
      value: textMl,
      set: setTextMl,
      opts: optionsMl,
      setOpts: setOptionsMl,
      why: whyMl,
      setWhy: setWhyMl,
    },
  ]

  return (
    <li className={cn('rounded-2xl border p-3', q.approved ? 'border-[var(--pc-em)]/40' : q.mlNote || (bank && q.dayNumber === null) ? 'border-[#e8a33d]' : 'border-border')}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-extrabold text-fg-2 tabular-nums">Q{n}</span>
        {bank && (
          <Select
            compact
            className="min-w-0 flex-1 sm:max-w-xs sm:flex-none"
            ariaLabel={`Topic for question ${n}`}
            value={day === null ? '' : String(day)}
            onChange={(v) => setDay(v ? Number(v) : null)}
            disabled={locked || saving}
            options={[
              { value: '', label: 'Unsorted: choose a topic' },
              ...topics.map((t) => ({
                value: String(t.dayNumber),
                label: `Day ${t.dayNumber} · ${t.title}`,
              })),
            ]}
          />
        )}
        <span className="ml-auto flex items-center gap-1">
          {q.approved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--pc-em)_14%,transparent)] px-2 py-0.5 text-[11px] font-bold text-[color:var(--pc-em)]">
              <Check className="size-3" aria-hidden /> Approved
            </span>
          )}
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? `Close question ${n}` : `Edit question ${n}`} className="flex size-9 items-center justify-center rounded-full text-fg-2 hover:bg-canvas hover:text-fg">
            {open ? <X className="size-4" aria-hidden /> : <Pencil className="size-4" aria-hidden />}
          </button>
          {bank && (
            <button
              type="button"
              onClick={() => window.confirm('Remove this question?') && run(onRemove)}
              disabled={locked || saving}
              aria-label={`Remove question ${n}`}
              className="flex size-9 items-center justify-center rounded-full text-fg-2 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          )}
        </span>
      </div>

      {q.mlNote && (
        <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-[#fff6e5] px-2.5 py-1.5 text-xs font-semibold text-[#7a4b00]">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> Check: {q.mlNote}
        </p>
      )}

      <div className="mt-2 grid gap-3 md:grid-cols-2">
        {sides.map((side) => (
          <div key={side.code} className="min-w-0 space-y-1.5" lang={side.code}>
            <p className="text-[11px] font-bold text-fg-2">{side.lang}</p>
            {open ? (
              <textarea aria-label={`${side.lang} question ${n}`} value={side.value} rows={3} onChange={(e) => side.set(e.target.value)} className={cn(field, 'font-semibold')} />
            ) : (
              <p className="text-sm leading-relaxed font-semibold">{side.value || <span className="font-normal text-fg-2">Not translated yet</span>}</p>
            )}
            <ul className="space-y-1">
              {side.opts.map((o, i) => (
                <li key={i} className={cn('flex items-center gap-2 rounded-lg px-2 py-1 text-[13px]', correct === i && 'bg-[color-mix(in_srgb,var(--pc-em)_12%,transparent)] font-bold')}>
                  {open && side.code === 'en' ? (
                    <button
                      type="button"
                      onClick={() => setCorrect(i)}
                      aria-pressed={correct === i}
                      aria-label={`Option ${LETTERS[i]} is the right answer`}
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold',
                        correct === i ? 'border-[var(--pc-em)] bg-[var(--pc-em)] text-white' : 'border-border',
                      )}
                    >
                      {LETTERS[i]}
                    </button>
                  ) : (
                    <span className="w-4 shrink-0 text-xs font-bold text-fg-2">{LETTERS[i]}</span>
                  )}
                  {open ? (
                    <input
                      aria-label={`${side.lang} option ${LETTERS[i]}`}
                      value={o}
                      onChange={(e) => side.setOpts(side.opts.map((x, k) => (k === i ? e.target.value : x)))}
                      className={cn(field, 'h-9 py-1')}
                    />
                  ) : (
                    <span className="min-w-0 flex-1">{o || '…'}</span>
                  )}
                </li>
              ))}
            </ul>
            {open ? (
              <input
                aria-label={`${side.lang} explanation ${n}`}
                value={side.why}
                placeholder="Why (shown after the exam)"
                onChange={(e) => side.setWhy(e.target.value)}
                className={cn(field, 'h-9 py-1')}
              />
            ) : (
              side.why && <p className="text-xs leading-relaxed text-fg-2">{side.why}</p>
            )}
          </div>
        ))}
      </div>

      {(open || !q.approved) && (
        <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
          {error && (
            <p role="alert" className="min-w-0 flex-1 text-xs font-semibold text-red-600">
              {error}
            </p>
          )}
          {open && (
            <button type="button" onClick={() => save(false)} disabled={locked || saving} className="h-9 rounded-full border border-border px-4 text-xs font-bold disabled:opacity-50">
              Save only
            </button>
          )}
          <button
            type="button"
            onClick={() => save(true)}
            disabled={locked || saving || !textMl}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-night px-4 text-xs font-bold text-on-night disabled:opacity-40"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />} Approve
          </button>
        </div>
      )}
    </li>
  )
}
