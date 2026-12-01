'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Copy, Globe, Lock, Loader2, RefreshCw, Repeat, Trash2 } from 'lucide-react'
import {
  IntelApiError,
  asOfText,
  intelApi,
  noteAsText,
  notesChanged,
  periodText,
  type IntelNote,
  type NoteView,
  type Reaction,
} from '@/modules/intel/client/intel-client'
import { MetaBuilderMark } from './metabuilder-mark'
import { NoteBody, NotePreview } from './note-body'
import { useIntelForms } from './intel-forms'

/** The agent's mark: MetaBuilder's logo. */
export function AgentMark({ size = 22 }: { size?: number }) {
  return <MetaBuilderMark size={size} />
}

function Chip({ tone = 'stone', children }: { tone?: 'stone' | 'violet' | 'emerald' | 'amber' | 'sky' | 'rose'; children: ReactNode }) {
  const tones = {
    stone: 'bg-muted text-foreground/80',
    violet: 'bg-primary/10 text-primary',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-800',
    sky: 'bg-sky-50 text-sky-700',
    rose: 'bg-rose-50 text-rose-700',
  }
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>{children}</span>
}

function errorText(err: unknown): string {
  if (err instanceof IntelApiError) return err.message
  return 'That did not work. Try again in a moment.'
}

/** Who asked: "asked by you", "asked by Arjun", or that the agent noticed it itself. */
function askedLine(n: IntelNote, mine: boolean): ReactNode {
  if (n.origin === 'agent' || !n.owner_email) return <Chip>Noticed on its own</Chip>
  return (
    <span>
      asked by <b className="font-semibold text-foreground">{mine ? 'you' : n.asked_by || 'someone'}</b>
    </span>
  )
}

/** The question the note answers, when a person asked one (the agent's own notes have none). */
function questionOf(n: IntelNote): string | null {
  const q = (n.asked_text || '').trim()
  return q && n.origin !== 'agent' && n.owner_email ? q : null
}

/**
 * The question, first and largest: a note is read as "what is this about?" before
 * "what does it say?". The answer follows, set in under a thin rule.
 */
function Question({ n, mine, compact }: { n: IntelNote; mine: boolean; compact?: boolean }) {
  const q = questionOf(n)
  if (!q) return null
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">{mine ? 'You asked' : `${n.asked_by || 'Someone'} asked`}</p>
      <h4 className={`font-semibold leading-snug text-foreground [text-wrap:pretty] ${compact ? 'line-clamp-3 text-[13px]' : 'text-[15px]'}`}>{q}</h4>
    </div>
  )
}

const NOT_USEFUL: { reaction: Reaction; label: string; hint: string }[] = [
  { reaction: 'not_useful', label: "Don't care about this", hint: 'It stops repeating and won’t come back' },
  { reaction: 'wrong', label: 'This is wrong', hint: 'The agent checks it again and corrects it' },
  { reaction: 'too_often', label: 'Too often', hint: 'Keep it, but every four weeks' },
]

/**
 * One note. `compact` is the strip's preview (title and two lines; tap to open);
 * the full card has the evidence, the period, the caveat and the actions.
 */
export function NoteCard({
  view,
  compact = false,
  highlight = false,
  onOpen,
  onToast,
}: {
  view: NoteView
  compact?: boolean
  highlight?: boolean
  onOpen?: () => void
  onToast: (text: string) => void
}) {
  const n = view.note
  const actions = useIntelForms()
  const [menu, setMenu] = useState(false)
  const [form, setForm] = useState(false)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [highlight])

  const [busy, setBusy] = useState(false)
  const change = {
    mutate: async (args: { op: Parameters<typeof intelApi.change>[1]; body?: Record<string, unknown>; done: string }) => {
      setBusy(true)
      try {
        await intelApi.change(n.id, args.op, args.body)
        onToast(args.done)
        notesChanged()
      } catch (err) {
        onToast(errorText(err))
      } finally {
        setBusy(false)
      }
    },
  }
  const working = n.state === 'refreshing'
  const owner = view.mine || !n.owner_email
  const period = periodText(n.period_from, n.period_to)
  const Form = n.action ? actions[n.action.name] : undefined

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(noteAsText(n))
      onToast('Copied, with its links')
    } catch {
      onToast('Your browser did not allow copying')
    }
  }

  const visibility = owner && n.owner_email ? (
    <button
      type="button"
      disabled={busy}
      onClick={(e) => {
        e.stopPropagation()
        const next = n.visibility === 'app' ? 'owner' : 'app'
        change.mutate({ op: 'visibility', body: { visibility: next }, done: next === 'app' ? 'Now visible to everyone who can see this page' : 'Now only you' })
      }}
      title={n.visibility === 'app' ? 'Shared with everyone who can see this page. Tap to keep it to yourself.' : 'Only you can see this. Tap to share it.'}
      className={`ml-auto inline-flex min-h-[28px] items-center gap-1 rounded-full border px-2 text-[11px] ${n.visibility === 'app' ? 'border-green-200 bg-green-50 text-green-700' : 'border-border bg-card text-muted-foreground'}`}
    >
      {n.visibility === 'app' ? <Globe size={11} /> : <Lock size={11} />}
      {n.visibility === 'app' ? 'Everyone' : 'Only me'}
    </button>
  ) : (
    <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground">
      {n.visibility === 'app' ? <Globe size={11} /> : <Lock size={11} />} {n.visibility === 'app' ? 'Shared' : 'Private'}
    </span>
  )

  const shell = `relative flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-3 text-left sm:p-3.5 ${
    highlight ? 'border-primary ring-2 ring-primary/20' : 'border-border hover:border-primary/40'
  } ${working ? 'opacity-80' : ''}`

  if (compact) {
    return (
      <button type="button" onClick={onOpen} className={shell} data-note-id={n.id}>
        {view.unread && <span aria-label="New" className="absolute -left-px bottom-3 top-3 w-[3px] rounded-r bg-primary" />}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <AgentMark /> {working ? <span className="inline-flex items-center gap-1"><Loader2 size={11} className="animate-spin" /> Working on it…</span> : asOfText(n.as_of)}
          {n.repeat && <Chip tone="violet">Repeats {n.repeat.label}</Chip>}
        </div>
        <Question n={n} mine={view.mine} compact />
        {questionOf(n) ? (
          <div className="border-l-2 border-primary/25 pl-2.5">
            {n.title && <p className="text-xs font-medium text-foreground/80">{n.title}</p>}
            {n.body && <NotePreview body={n.body} />}
          </div>
        ) : (
          <>
            <h4 className="text-[13px] font-semibold leading-snug [text-wrap:balance]">{n.title || n.asked_text}</h4>
            {n.body && <NotePreview body={n.body} />}
          </>
        )}
      </button>
    )
  }

  return (
    <article ref={ref} className={shell} data-note-id={n.id}>
      {view.unread && <span aria-label="New" className="absolute -left-px bottom-3 top-3 w-[3px] rounded-r bg-primary" />}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
        <AgentMark />
        <b className="font-semibold text-foreground">Agent</b>
        <span>·</span>
        {!questionOf(n) && (
          <>
            {askedLine(n, view.mine)}
            <span>·</span>
          </>
        )}
        {n.repeat ? <Chip tone="violet">Repeats {n.repeat.label}</Chip> : <Chip>Made once</Chip>}
        {visibility}
      </div>
      {n.record_label && n.place_label && (
        <p className="text-[11px] text-muted-foreground">
          on {n.record_label} · {n.place_label}
        </p>
      )}
      <Question n={n} mine={view.mine} />
      {working && (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Loader2 size={13} className="mt-0.5 shrink-0 animate-spin" />
          <span>
            {n.version === 0 ? 'Working on it — usually one to three minutes. You can leave; you’ll get a notification.' : 'Refreshing — the last version stays here until the new one is ready.'}
            {n.failure?.reason && <span className="block text-amber-800">{n.failure.reason}</span>}
          </span>
        </p>
      )}
      {questionOf(n) ? (
        (n.title || n.body) && (
          <div className="space-y-1 border-l-2 border-primary/25 pl-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Answer</p>
            {n.title && <p className="text-[13px] font-semibold leading-snug text-foreground/90 [text-wrap:balance]">{n.title}</p>}
            {n.body && <NoteBody body={n.body} />}
          </div>
        )
      ) : (
        <>
          <h4 className="text-sm font-semibold leading-snug [text-wrap:balance]">{n.title || n.asked_text}</h4>
          {n.body && <NoteBody body={n.body} />}
        </>
      )}
      {n.caveat && <p className="text-xs italic text-muted-foreground">{n.caveat}</p>}
      {n.evidence.length > 0 && (
        <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
          <span>Rests on</span>
          {n.evidence.map((e) => (
            <a key={e.url + e.label} href={e.url} className="max-w-full [overflow-wrap:anywhere] text-primary hover:underline">
              {e.label}
            </a>
          ))}
        </div>
      )}
      {(n.as_of || period) && n.version > 0 && (
        <p className="text-[11px] text-muted-foreground">
          {n.as_of && <>as of {asOfText(n.as_of)}</>}
          {period && <> · about {period}</>}
        </p>
      )}
      {(n.change_note || (n.failure && !working) || n.request || n.accepted_at) && (
        <div className="flex flex-wrap gap-1.5">
          {n.change_note && <Chip tone={/^correct/i.test(n.change_note) ? 'amber' : 'stone'}>{n.change_note}</Chip>}
          {n.failure && !working && <Chip tone="amber">{n.failure.reason}</Chip>}
          {n.request && <Chip tone="sky">Requested · #{n.request.ticket_id}</Chip>}
          {n.accepted_at && n.action && <Chip tone="emerald">{n.action.label} — done</Chip>}
        </div>
      )}
      {!working && n.state !== 'failed' && (
        <div className="relative flex flex-wrap items-center gap-1 pt-0.5">
          {n.action && Form && !n.accepted_at && (
            <button type="button" onClick={() => setForm(true)} className="inline-flex min-h-[32px] items-center rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/90">
              {n.action.label}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => change.mutate({ op: 'react', body: { reaction: 'useful' }, done: 'Thanks — the agent builds on it' })}
            className="inline-flex min-h-[32px] items-center rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-muted/60 disabled:opacity-50"
          >
            Useful
          </button>
          <span className="relative">
            <button
              type="button"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
              className="inline-flex min-h-[32px] items-center rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              Not useful ▾
            </button>
            {menu && (
              <span className="absolute left-0 top-full z-20 mt-1 flex w-60 flex-col rounded-xl border border-border bg-card p-1 shadow-lg">
                {NOT_USEFUL.map((o) => (
                  <button
                    key={o.reaction}
                    type="button"
                    onClick={() => {
                      setMenu(false)
                      change.mutate({ op: 'react', body: { reaction: o.reaction }, done: o.reaction === 'wrong' ? 'The agent will check it again and correct it' : 'Noted — the agent adjusts' })
                    }}
                    className="rounded-lg px-2.5 py-2 text-left text-xs hover:bg-muted"
                  >
                    {o.label}
                    <span className="block text-[11px] text-muted-foreground">{o.hint}</span>
                  </button>
                ))}
              </span>
            )}
          </span>
          {owner && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => change.mutate({ op: 'refresh', done: 'Refreshing — ready in a few minutes; you’ll get a notification' })}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <RefreshCw size={12} /> Refresh
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  n.repeat
                    ? change.mutate({ op: 'repeat', body: { on: false }, done: 'Stopped repeating — the note stays' })
                    : change.mutate({ op: 'repeat', body: { on: true }, done: 'It will be redone every Monday morning' })
                }
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <Repeat size={12} /> {n.repeat ? 'Stop repeating' : 'Repeat weekly'}
              </button>
            </>
          )}
          <button type="button" onClick={copy} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground">
            <Copy size={12} /> Copy
          </button>
          {owner && (
            <button
              type="button"
              disabled={busy}
              title="Remove this note"
              aria-label="Remove this note"
              onClick={() => change.mutate({ op: 'remove', done: 'Removed' })}
              className="ml-auto inline-flex min-h-[32px] items-center rounded-lg px-2 text-muted-foreground hover:text-red-600 disabled:opacity-50"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      )}
      {n.state === 'failed' && owner && (
        <div className="flex gap-1">
          <button type="button" disabled={busy} onClick={() => change.mutate({ op: 'refresh', done: 'Trying again' })} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-muted/60">
            <RefreshCw size={12} /> Try again
          </button>
          <button type="button" disabled={busy} onClick={() => change.mutate({ op: 'remove', done: 'Removed' })} className="inline-flex min-h-[32px] items-center rounded-lg px-2 text-xs text-muted-foreground">
            Remove
          </button>
        </div>
      )}
      {form && Form && n.action && (
        <Form
          note={n}
          onClose={() => setForm(false)}
          onSaved={(text) => {
            setForm(false)
            change.mutate({ op: 'accept', done: text })
          }}
        />
      )}
    </article>
  )
}
