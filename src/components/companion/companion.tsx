'use client'

import Link from 'next/link'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUp, ArrowUpRight, CheckCheck, FileText, LayoutGrid, Maximize2, Mic, Minimize2, Minus, Paperclip, Square, X } from 'lucide-react'
import { ACTION_LABEL, MAX_ATTACHMENT_BYTES, actionsFor, type CompanionAction, type CompanionMode } from '@/modules/companion/domain/companion'
import { cn } from '@/lib/utils'
import { MithraAvatar, type MithraMood } from './mithra-avatar'

/** Other parts of the app (the phone top bar's button) open and close the chat with this event. */
export const MITHRA_TOGGLE = 'mithra:toggle'
export const toggleMithra = () => window.dispatchEvent(new Event(MITHRA_TOGGLE))

interface Msg {
  id: string
  author: 'me' | 'mithra'
  kind: 'text' | 'hello' | 'briefing' | 'quiz' | 'weak' | 'today' | 'behind' | 'top' | 'welcome' | 'notice'
  body: string
  data: unknown
  createdAt: string
  /** Shown while it is being sent; replaced by the saved one. */
  pending?: boolean
  failed?: boolean
}

interface Chat {
  mode: CompanionMode
  aiLeft: number
  messages: Msg[]
}

type Lang = 'en-IN' | 'ml-IN'

// The browser's own speech-to-text (Chrome, Edge, Safari): free, nothing leaves for our AI until sent.
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start(): void
  stop(): void
}
function newRecognition(): Recognition | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return Ctor ? new Ctor() : null
}

const ACCEPT = 'image/*,application/pdf'

/**
 * Mithra, the companion: a small chat window like a messaging app. On a computer it floats above its
 * round button in the corner; on a phone it fills the screen and opens from the top bar. The day starts
 * with Mithra's hello and its option buttons (staff also get the class at a glance). Typed or spoken
 * messages, with a photo or PDF if wanted, go to the AI; the buttons are answered from the app's data.
 */
export function Companion() {
  const [open, setOpen] = useState(false)
  const [chat, setChat] = useState<Chat | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [mood, setMood] = useState<MithraMood>('listening')
  /** A computer can widen the window for a long answer. */
  const [big, setBig] = useState(false)
  /** The option buttons, shown on demand from the menu button. */
  const [menu, setMenu] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [listening, setListening] = useState(false)
  const [lang, setLang] = useState<Lang>('en-IN')
  const [canSpeak, setCanSpeak] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const recognition = useRef<Recognition | null>(null)
  const seq = useRef(0)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/companion', { cache: 'no-store' })
      if (!res.ok) throw new Error()
      setChat((await res.json()) as Chat)
      setLoadError(false)
    } catch {
      setLoadError(true)
    }
  }, [])

  // The chat loads the first time it opens.
  const isOpen = useRef(false)
  const started = useRef(false)
  const toggle = useCallback(() => {
    const next = !isOpen.current
    isOpen.current = next
    setOpen(next)
    if (next && !started.current) {
      started.current = true
      setCanSpeak(!!newRecognition())
      void load()
    }
  }, [load])
  const close = useCallback(() => {
    isOpen.current = false
    recognition.current?.stop()
    setOpen(false)
  }, [])

  useEffect(() => {
    window.addEventListener(MITHRA_TOGGLE, toggle)
    return () => window.removeEventListener(MITHRA_TOGGLE, toggle)
  }, [toggle])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  // Keep the newest message in view.
  useEffect(() => {
    const el = list.current
    if (el) el.scrollTop = el.scrollHeight
  }, [chat?.messages.length, busy, open, menu])

  /** A photo's preview, made when it is picked and freed when it goes. */
  const [preview, setPreview] = useState<string | null>(null)
  function attach(f: File | null) {
    if (preview) URL.revokeObjectURL(preview)
    setPreview(f && f.type.startsWith('image/') ? URL.createObjectURL(f) : null)
    setFile(f)
  }

  async function post(body: BodyInit, json: boolean, mine: Omit<Msg, 'id' | 'createdAt'>) {
    if (busy || !chat) return
    const tempId = `tmp-${++seq.current}`
    const temp: Msg = { ...mine, id: tempId, createdAt: new Date().toISOString(), pending: true }
    setChat((c) => c && { ...c, messages: [...c.messages, temp] })
    setBusy(true)
    setMenu(false)
    setMood('thinking')
    try {
      const res = await fetch('/api/companion', { method: 'POST', headers: json ? { 'content-type': 'application/json' } : undefined, body })
      const out = (await res.json().catch(() => ({}))) as { added?: Msg[]; aiLeft?: number; error?: string }
      if (!res.ok || !out.added) {
        const note: Msg = {
          id: `err-${++seq.current}`,
          author: 'mithra',
          kind: 'notice',
          body: res.status === 503 ? "I can't think right now — my AI isn't switched on. The options still work." : out.error || 'That didn’t go through. Please try again.',
          data: null,
          createdAt: new Date().toISOString(),
        }
        setChat((c) => c && { ...c, messages: [...c.messages.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m)), note] })
        setMood('listening')
        return
      }
      setChat((c) => c && { ...c, aiLeft: out.aiLeft ?? c.aiLeft, messages: [...c.messages.filter((m) => m.id !== tempId), ...out.added!] })
      setMood('cheering')
      setTimeout(() => setMood('listening'), 1600)
    } finally {
      setBusy(false)
    }
  }

  function send() {
    const t = text.trim()
    if (!t && !file) return
    recognition.current?.stop()
    setText('')
    if (file) {
      const form = new FormData()
      form.set('text', t)
      form.set('file', file)
      attach(null)
      void post(form, false, { author: 'me', kind: 'text', body: t || 'Please explain this.', data: { attachment: { name: file.name, image: file.type.startsWith('image/') } } })
    } else {
      void post(JSON.stringify({ text: t }), true, { author: 'me', kind: 'text', body: t, data: null })
    }
  }

  const act = (a: CompanionAction) => void post(JSON.stringify({ action: a }), true, { author: 'me', kind: 'text', body: ACTION_LABEL[a], data: null })

  function pick(f: File | undefined) {
    setFileError(null)
    if (!f) return
    if (!f.type.startsWith('image/') && f.type !== 'application/pdf' && !/\.(pdf|png|jpe?g|webp|gif)$/i.test(f.name)) return setFileError('Only photos and PDFs.')
    if (f.size > MAX_ATTACHMENT_BYTES) return setFileError('That file is too big — up to 10 MB, please.')
    attach(f)
    input.current?.focus()
  }

  /** Speak instead of typing: the words land in the message box to check before sending. */
  function listen(language: Lang = lang) {
    if (listening) return recognition.current?.stop()
    const r = newRecognition()
    if (!r) return
    recognition.current = r
    r.lang = language
    r.interimResults = true
    r.continuous = false
    const before = text.trim()
    r.onresult = (e) => {
      const said = Array.from(e.results)
        .map((res) => res[0]?.transcript ?? '')
        .join(' ')
        .trim()
      setText(before ? `${before} ${said}` : said)
    }
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    setListening(true)
    r.start()
  }

  function switchLang() {
    const next: Lang = lang === 'en-IN' ? 'ml-IN' : 'en-IN'
    setLang(next)
    if (listening) {
      recognition.current?.stop()
      setTimeout(() => listen(next), 250)
    }
  }

  const actions = chat ? actionsFor(chat.mode) : []
  const canType = !!chat && chat.aiLeft > 0
  const ready = !!text.trim() || !!file

  return (
    <>
      {/* The round button, bottom right on a computer (phones open it from the top bar). */}
      <button
        type="button"
        onClick={toggle}
        aria-label={open ? 'Close Mithra' : 'Chat with Mithra'}
        aria-expanded={open}
        className="mithra-launcher fixed right-6 bottom-6 z-40 hidden rounded-full transition-transform hover:scale-105 active:scale-95 lg:block"
      >
        <MithraAvatar size={68} mood={open ? 'cheering' : 'listening'} animated />
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="Chat with Mithra"
          className={cn(
            'mithra-window font-nav fixed inset-0 z-50 flex flex-col overflow-hidden lg:inset-auto lg:right-6 lg:bottom-[6.75rem] lg:rounded-[22px]',
            big ? 'lg:h-[min(720px,calc(100dvh-9rem))] lg:w-[520px]' : 'lg:h-[min(500px,calc(100dvh-9rem))] lg:w-[360px]',
          )}
        >
          <header className="mithra-head flex items-center gap-2.5 pt-[max(0.75rem,env(safe-area-inset-top))] pr-3 pb-3 pl-3.5">
            <MithraAvatar size={40} mood={busy ? 'thinking' : mood} animated />
            <div className="min-w-0 flex-1">
              <p className="text-base leading-tight font-extrabold">Mithra</p>
              <p className="mithra-status text-xs">{busy ? 'typing…' : listening ? 'listening…' : 'online'}</p>
            </div>
            <button type="button" onClick={() => setBig((b) => !b)} aria-label={big ? 'Make smaller' : 'Make bigger'} className="mithra-icon-btn hidden lg:flex">
              {big ? <Minimize2 className="size-[18px]" /> : <Maximize2 className="size-[18px]" />}
            </button>
            <button type="button" onClick={close} aria-label="Close" className="mithra-icon-btn">
              <X className="size-5 lg:hidden" />
              <Minus className="hidden size-[18px] lg:block" />
            </button>
          </header>

          <div ref={list} className="mithra-wall flex flex-1 flex-col gap-1.5 overflow-y-auto px-3 pt-3 pb-1.5">
            {loadError && (
              <div className="mithra-in self-center rounded-2xl px-4 py-3 text-center text-sm">
                Couldn&rsquo;t open the chat.{' '}
                <button type="button" onClick={() => void load()} className="font-bold underline">
                  Try again
                </button>
              </div>
            )}
            {!chat && !loadError && <Typing />}
            {chat?.messages.map((m, i) => (
              <Fragment key={m.id}>
                {dayOf(m.createdAt) !== dayOf(chat.messages[i - 1]?.createdAt) && <DayLabel iso={m.createdAt} />}
                <Message m={m} onAction={act} busy={busy} />
              </Fragment>
            ))}
            {busy && <Typing />}
          </div>

          {chat && (
            <div className="mithra-foot flex flex-col gap-2 px-2.5 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              {menu && (
                <div className="flex flex-wrap gap-1.5">
                  {actions.map((a) => (
                    <button key={a} type="button" disabled={busy} onClick={() => act(a)} className="mithra-chip">
                      {ACTION_LABEL[a]}
                    </button>
                  ))}
                </div>
              )}
              {file && (
                <div className="mithra-in flex items-center gap-2 self-start rounded-xl py-1.5 pr-1.5 pl-2 text-[13px]">
                  {preview ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a local, not-yet-uploaded photo
                    <img src={preview} alt="" className="size-9 rounded-md object-cover" />
                  ) : (
                    <FileText className="mithra-tick size-5" />
                  )}
                  <span className="max-w-[12rem] truncate">{file.name}</span>
                  <button type="button" onClick={() => attach(null)} aria-label="Remove the file" className="mithra-icon-btn mithra-icon-btn-dark size-7">
                    <X className="size-4" />
                  </button>
                </div>
              )}
              {fileError && <p className="mithra-warn-ink px-1 text-[12px] font-semibold">{fileError}</p>}
              {listening && (
                <div className="flex items-center gap-2 px-1 text-[12.5px]">
                  <span className="mithra-rec" />
                  <span className="mithra-sub flex-1">Listening in {lang === 'en-IN' ? 'English' : 'Malayalam'}…</span>
                  <button type="button" onClick={switchLang} className="mithra-btn mithra-btn-soft h-7 px-2.5 text-[12px]">
                    {lang === 'en-IN' ? 'മലയാളം' : 'English'}
                  </button>
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  send()
                }}
                className="flex items-end gap-1.5"
              >
                <div className="mithra-input flex min-h-[42px] flex-1 items-end rounded-[21px] pr-1 pl-1">
                  <button type="button" onClick={() => setMenu((m) => !m)} aria-label="Options" aria-expanded={menu} className="mithra-icon-btn mithra-icon-btn-dark size-[38px]">
                    <LayoutGrid className="size-[18px]" />
                  </button>
                  <label className="sr-only" htmlFor="mithra-input">
                    Message Mithra
                  </label>
                  <textarea
                    id="mithra-input"
                    ref={input}
                    rows={1}
                    value={text}
                    maxLength={1500}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        send()
                      }
                    }}
                    placeholder={canType ? (chat.mode === 'coach' ? 'Ask a doubt…' : 'Ask anything…') : 'Back tomorrow — use the options'}
                    disabled={!canType}
                    className="max-h-32 min-w-0 flex-1 resize-none bg-transparent px-1 py-2.5 text-sm mithra-textarea outline-none"
                  />
                  <input ref={picker} type="file" accept={ACCEPT} hidden onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />
                  <button
                    type="button"
                    disabled={!canType || busy}
                    onClick={() => picker.current?.click()}
                    aria-label="Attach a photo or PDF"
                    className="mithra-icon-btn mithra-icon-btn-dark size-[38px]"
                  >
                    <Paperclip className="size-[18px]" />
                  </button>
                </div>
                {ready || !canSpeak ? (
                  <button type="submit" disabled={busy || !ready || !canType} aria-label="Send" className="mithra-send">
                    <ArrowUp className="size-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy || !canType}
                    onClick={() => listen()}
                    aria-label={listening ? 'Stop listening' : 'Speak your message'}
                    className={cn('mithra-send', listening && 'mithra-send-rec')}
                  >
                    {listening ? <Square className="size-4 fill-current" /> : <Mic className="size-5" />}
                  </button>
                )}
              </form>
              {chat.aiLeft <= 5 && (
                <p className="mithra-sub text-center text-[11.5px]">{chat.aiLeft > 0 ? `${chat.aiLeft} questions left today` : 'That’s today’s questions — the options still work'}</p>
              )}
            </div>
          )}
        </section>
      )}
    </>
  )
}

function Bubble({ author, children, failed }: { author: 'me' | 'mithra'; children: React.ReactNode; failed?: boolean }) {
  return (
    <div
      className={cn(
        'max-w-[86%] rounded-[14px] px-2.5 pt-2 pb-1.5 text-sm leading-snug',
        author === 'me' ? 'mithra-out self-end rounded-tr-[4px]' : 'mithra-in self-start rounded-tl-[4px]',
        failed && 'opacity-60',
      )}
    >
      {children}
    </div>
  )
}

function Typing() {
  return (
    <div className="mithra-in flex gap-1 self-start rounded-[14px] rounded-tl-[4px] px-4 py-3.5" aria-label="Mithra is typing">
      <span className="mithra-dot" />
      <span className="mithra-dot [animation-delay:0.15s]" />
      <span className="mithra-dot [animation-delay:0.3s]" />
    </div>
  )
}

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const dayOf = (iso: string | undefined) => (iso ? new Date(iso).toDateString() : '')

/** "Today", "Yesterday" or the date, between messages of different days. */
function DayLabel({ iso }: { iso: string }) {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  const label = d.toDateString() === today.toDateString() ? 'Today' : d.toDateString() === yesterday.toDateString() ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'short' })
  return <span className="mithra-day my-1 self-center rounded-lg px-2.5 py-0.5 text-[11.5px] font-semibold">{label}</span>
}

function OptionButtons({ actions, onAction, busy }: { actions: CompanionAction[]; onAction: (a: CompanionAction) => void; busy: boolean }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {actions.map((a, i) => (
        <button key={a} type="button" disabled={busy} onClick={() => onAction(a)} className={cn('mithra-btn', i > 0 && 'mithra-btn-soft')}>
          {ACTION_LABEL[a]}
        </button>
      ))}
    </div>
  )
}

function Message({ m, onAction, busy }: { m: Msg; onAction: (a: CompanionAction) => void; busy: boolean }) {
  if (m.author === 'me') {
    const att = (m.data as { attachment?: { name: string; image: boolean } } | null)?.attachment
    return (
      <Bubble author="me" failed={m.failed}>
        {att && (
          <span className="mithra-attach mb-1 flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold">
            <Paperclip className="size-3.5 shrink-0" />
            <span className="truncate">{att.name}</span>
          </span>
        )}
        <span className="whitespace-pre-wrap">{m.body}</span>
        <span className="mithra-time mt-0.5 flex items-center justify-end gap-1">
          {m.failed ? 'not sent' : time(m.createdAt)}
          {!m.pending && !m.failed && <CheckCheck className="mithra-tick size-3.5" />}
        </span>
      </Bubble>
    )
  }
  const options = (m.data as { actions?: CompanionAction[] } | null)?.actions
  return (
    <Bubble author="mithra">
      <Rich text={m.body} />
      {m.kind === 'briefing' && <BriefingCard data={m.data} />}
      {m.kind === 'today' && <TodayCard data={m.data} />}
      {m.kind === 'weak' && <WeakCard data={m.data} />}
      {m.kind === 'quiz' && <QuizCard data={m.data} />}
      {m.kind === 'behind' && <BehindCard data={m.data} />}
      {m.kind === 'top' && <TopCard data={m.data} />}
      {m.kind === 'welcome' && <OptionButtons actions={['today', 'quiz']} onAction={onAction} busy={busy} />}
      {(m.kind === 'hello' || m.kind === 'briefing') && options?.length ? <OptionButtons actions={options} onAction={onAction} busy={busy} /> : null}
      <span className="mithra-time mt-0.5 block text-right">{time(m.createdAt)}</span>
    </Bubble>
  )
}

/** Staff's class at a glance: the day's figures, and who hasn't finished yet. */
function BriefingCard({ data }: { data: unknown }) {
  const b = (data as { briefing?: { started: number; doneToday: number; avgAttendance: number | null; behind: { name: string; missed: number }[]; behindCount: number } | null } | null)?.briefing
  if (!b || !b.started) return null
  const figures = [
    { label: 'Done today', value: `${b.doneToday}/${b.started}` },
    { label: 'Attendance', value: b.avgAttendance === null ? '—' : `${b.avgAttendance}%` },
    { label: 'Not done', value: String(b.behindCount) },
  ]
  return (
    <div className="mt-2 flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-1.5 text-center">
        {figures.map((f) => (
          <div key={f.label} className="mithra-card flex flex-col rounded-xl px-1 py-1.5">
            <b className="text-[17px] leading-tight">{f.value}</b>
            <span className="mithra-sub text-[11px]">{f.label}</span>
          </div>
        ))}
      </div>
      {b.behind.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {b.behind.map((s) => (
            <span key={s.name} className={cn('rounded-full px-2 py-0.5 text-[12px]', s.missed >= 2 ? 'mithra-pill-warn' : 'mithra-card')}>
              {s.name}
              {s.missed > 0 && ` · ${s.missed} missed`}
            </span>
          ))}
          {b.behindCount > b.behind.length && <span className="mithra-card rounded-full px-2 py-0.5 text-[12px]">+{b.behindCount - b.behind.length} more</span>}
        </div>
      )}
    </div>
  )
}

function TopCard({ data }: { data: unknown }) {
  const t = data as { top: { name: string; score: number; attendancePct: number | null }[] } | null
  if (!t?.top.length) return null
  return (
    <div className="mt-2 flex flex-col gap-1">
      {t.top.map((p, i) => (
        <div key={p.name} className="mithra-card flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px]">
          <b className="mithra-gold w-4 text-center">{i + 1}</b>
          <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
          <span className="mithra-sub">{p.attendancePct !== null ? `${p.attendancePct}% days · ` : ''}</span>
          <b>{p.score}</b>
        </div>
      ))}
    </div>
  )
}

/** **bold** and "- " bullets: all the formatting Mithra uses. */
function Rich({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <div className="flex flex-col gap-1">
      {lines.map((line, i) => {
        const bullet = /^\s*[-*•]\s+/.test(line)
        const content = line.replace(/^\s*[-*•]\s+/, '')
        if (!content.trim()) return null
        const parts = content.split(/(\*\*[^*]+\*\*)/g).map((p, j) => (p.startsWith('**') && p.endsWith('**') ? <strong key={j}>{p.slice(2, -2)}</strong> : <Fragment key={j}>{p}</Fragment>))
        return bullet ? (
          <p key={i} className="flex gap-2">
            <span className="mithra-gold">•</span>
            <span>{parts}</span>
          </p>
        ) : (
          <p key={i}>{parts}</p>
        )
      })}
    </div>
  )
}

function TodayCard({ data }: { data: unknown }) {
  const t = data as { href: string; dayNumber: number; done: boolean } | null
  if (!t) return null
  return (
    <Link href={t.href} className="mithra-btn mt-2 inline-flex items-center gap-1.5">
      {t.done ? 'Open' : 'Start'} day {t.dayNumber}
      <ArrowUpRight className="size-4" />
    </Link>
  )
}

function WeakCard({ data }: { data: unknown }) {
  const w = data as {
    topics: { dayNumber: number; title: string; pct: number }[]
    subjects: { name: string; pct: number }[]
    examPct: number | null
  } | null
  if (!w) return null
  const rows = [...w.topics.map((t) => ({ label: t.title, pct: t.pct })), ...w.subjects.map((s) => ({ label: s.name, pct: s.pct }))]
  if (!rows.length && w.examPct === null) return null
  return (
    <div className="mt-2 flex flex-col gap-1.5">
      {rows.map((r) => (
        <div key={r.label} className="mithra-warn flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[13px]">
          <span className="min-w-0 flex-1 truncate font-bold">{r.label}</span>
          <b className="mithra-warn-ink">{r.pct}%</b>
        </div>
      ))}
      {w.examPct !== null && <p className="mithra-sub text-[12.5px]">Your exams average {w.examPct}%.</p>}
    </div>
  )
}

function BehindCard({ data }: { data: unknown }) {
  const b = data as { notDoneToday: { name: string; missed: number }[] } | null
  if (!b?.notDoneToday.length) return null
  const shown = b.notDoneToday.slice(0, 12)
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {shown.map((s) => (
        <span key={s.name} className={cn('rounded-full px-2.5 py-1 text-[12.5px]', s.missed >= 2 ? 'mithra-pill-warn' : 'mithra-card')}>
          {s.name}
          {s.missed > 0 && ` · ${s.missed} missed`}
        </span>
      ))}
      {b.notDoneToday.length > shown.length && <span className="mithra-card rounded-full px-2.5 py-1 text-[12.5px]">+{b.notDoneToday.length - shown.length} more</span>}
    </div>
  )
}

/** A quick quiz, one question at a time, marked on the spot. Practice only: nothing is saved. */
function QuizCard({ data }: { data: unknown }) {
  const quiz = data as {
    questions: {
      id: string
      text: string
      options: string[]
      correctIndex: number
      explanation: string | null
    }[]
  } | null
  const [at, setAt] = useState(0)
  const [picked, setPicked] = useState<(number | null)[]>([])
  if (!quiz?.questions.length) return null
  const qs = quiz.questions
  const done = at >= qs.length
  const score = picked.filter((p, i) => p === qs[i]?.correctIndex).length

  if (done) {
    const great = score >= Math.ceil(qs.length * 0.8)
    return (
      <div className="mithra-card mt-2.5 flex flex-col items-center gap-1 rounded-2xl p-4 text-center">
        <MithraAvatar size={44} mood={great ? 'cheering' : 'listening'} />
        <p className="text-lg font-extrabold">
          {score} of {qs.length}
        </p>
        <p className="mithra-sub text-[13px]">
          {great ? 'Superb! You know this well.' : score >= qs.length / 2 ? 'Good going — one more round makes it stick.' : 'No worries — read those topics once more and try again.'}
        </p>
      </div>
    )
  }

  const q = qs[at]
  const choice = picked[at] ?? null
  return (
    <div className="mithra-card mt-2.5 flex flex-col gap-2 rounded-2xl p-3">
      <p className="mithra-sub text-[11.5px] font-bold tracking-wider">
        QUESTION {at + 1} OF {qs.length}
      </p>
      <p className="text-[14.5px] font-bold">{q.text}</p>
      <div className="flex flex-col gap-1.5">
        {q.options.map((o, i) => {
          const state = choice === null ? '' : i === q.correctIndex ? 'mithra-opt-right' : i === choice ? 'mithra-opt-wrong' : 'opacity-60'
          return (
            <button
              key={i}
              type="button"
              disabled={choice !== null}
              onClick={() => setPicked((p) => Object.assign([...p], { [at]: i }))}
              className={cn('mithra-opt min-h-10 rounded-xl px-3 py-2 text-left text-[14px]', state)}
            >
              {o}
            </button>
          )
        })}
      </div>
      {choice !== null && (
        <>
          {q.explanation && <p className="mithra-sub text-[13px]">{q.explanation}</p>}
          <button type="button" onClick={() => setAt((n) => n + 1)} className="mithra-btn self-end">
            {at + 1 < qs.length ? 'Next' : 'See score'}
          </button>
        </>
      )}
    </div>
  )
}
