'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { Plus, X } from 'lucide-react'
import { IntelApiError, intelApi, notesChanged, reportPlace, type NoteView } from '@/modules/intel/client/intel-client'
import { useNotes } from '@/modules/intel/client/use-notes'
import { AgentMark, NoteCard } from './note-card'

/** The note asked for in the address (a notification opens `?mb_note=<id>`). */
export function useWantedNote(): number | null {
  const id = Number(useSearchParams().get('mb_note'))
  return Number.isInteger(id) && id > 0 ? id : null
}

function useWide(): boolean {
  const [wide, setWide] = useState(true)
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)')
    const on = () => setWide(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}

/** A short message at the bottom of the screen that goes away by itself. */
export function useToast(): [string | null, (text: string) => void] {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    if (!text) return
    const t = setTimeout(() => setText(null), 3200)
    return () => clearTimeout(t)
  }, [text])
  return [text, setText]
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-[70] flex justify-center px-4">
      <span className="max-w-md rounded-md bg-foreground px-3 py-2 text-center text-xs text-background shadow-lg">{text}</span>
    </div>
  )
}

function useMarkRead(notes: NoteView[] | null, open: boolean) {
  const key = (notes ?? []).map((n) => `${n.id}:${n.version}:${n.unread}`).join(',')
  useEffect(() => {
    if (!open || !notes) return
    const unread = notes.filter((n) => n.unread && n.note.state !== 'refreshing')
    if (unread.length === 0) return
    void Promise.allSettled(unread.map((n) => intelApi.read(n.id))).then(() => notesChanged())
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on what changed, not the array's identity
  }, [open, key])
}

/**
 * Where this place lives, for links to it: a page's path; for a record's place, a pattern with the record's id as {id}
 * ("/records?open={id}"), so a link to another record of it goes to that record.
 */
export function placeAddress(address: string, id?: string): string {
  const url = new URL(address, 'http://app.local')
  // A page is its path: whatever else is in the address (an open drawer, a filter) is
  // not the page, and a link to its notes must not reopen it.
  if (!id) return url.pathname
  url.searchParams.delete('mb_note')
  let out = `${url.pathname}${url.search}`
  {
    const enc = new URLSearchParams({ x: id }).toString().slice(2)
    out = out.split(`=${enc}`).join('={id}').split(`/${encodeURIComponent(id)}`).join('/{id}')
  }
  return out
}

/**
 * A place for MetaBuilder Intelligence notes: one line where a page or a record's view
 * wants the agent's notes. The name is the place's identity forever (never reuse one).
 *
 *   <AgentNotes place="records" label="Records" permission="record:view" />
 *   <AgentNotes place="record" id={record.id} label={record.title} kindLabel="Record" permission="record:view" />
 *
 * `id` is the record's id exactly as this app's address opens it, so a note's link always
 * lands on its record. It always renders its marker (`data-mb-place`), which the chat
 * widget reads so "add this here" lands here, and tells MetaBuilder the place exists.
 */
export function AgentNotes({
  place,
  id,
  label,
  permission,
  kindLabel,
}: {
  place: string
  id?: string
  label: string
  /** The permission key that sees this page: who may see shared notes here. */
  permission?: string
  kindLabel?: string
}) {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const isRecord = id !== undefined
  useEffect(() => {
    reportPlace({
      name: place,
      label: isRecord ? kindLabel || place : label,
      has_id: isRecord,
      resource: permission ?? null,
      url: placeAddress(`${pathname}${search ? `?${search}` : ''}`, id),
    })
    // Reported once per page load per place and address; see reportPlace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, isRecord])

  // Drawn (so the widget counts it as on screen) but visually hidden and out of the layout.
  const marker = <span aria-hidden className="sr-only" data-mb-place={place} data-mb-place-id={id ?? ''} data-mb-place-label={label} />
  return isRecord ? (
    <RecordNotes place={place} id={id!} label={label} marker={marker} />
  ) : (
    <PageStrip place={place} label={label} marker={marker} />
  )
}

function PageStrip({ place, label, marker }: { place: string; label: string; marker: ReactNode }) {
  const { notes } = useNotes(place, '')
  const wanted = useWantedNote()
  const wide = useWide()
  const [chosen, setOpen] = useState<boolean | null>(null)
  const [toast, setToast] = useToast()
  const list = notes ?? []
  // Opened from a notification (?mb_note=…): open on that note until the person closes it.
  const linked = wanted !== null && list.some((n) => n.id === wanted)
  const open = chosen ?? linked
  const focus = linked ? wanted : null
  useMarkRead(notes, open)
  const newCount = list.filter((n) => n.unread).length
  const newest = list[0]
  return (
    <div className={list.length === 0 ? 'contents' : ''}>
      {marker}
      {list.length > 0 && (
        <section className="overflow-hidden rounded-lg border border-primary/20 bg-gradient-to-t from-card to-primary/5">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-[44px] w-full items-center gap-2.5 px-3.5 py-2.5 text-left">
            <AgentMark size={26} />
            <span className="min-w-0 flex-1 text-[13px] leading-snug sm:truncate">
              <b className="font-semibold">{list.length} note{list.length === 1 ? '' : 's'}</b> on {label}
              {newCount > 0 && <span className="font-semibold text-primary"> · {newCount} new</span>}
              {newest && <span className="text-muted-foreground"> · newest: {String(newest.note.asked_text || newest.note.title)}</span>}
            </span>
            <span className="shrink-0 text-xs font-medium text-primary">{open ? 'Hide' : 'Show'}</span>
          </button>
          {open && wide && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-primary/20 bg-card p-3 lg:grid-cols-2 xl:grid-cols-3">
              {list.map((n) => (
                <NoteCard key={n.id} view={n} highlight={focus === n.id} onToast={setToast} />
              ))}
            </div>
          )}
        </section>
      )}
      {open && !wide && list.length > 0 && (
        <NotesSheet title={`Notes on ${label}`} onClose={() => setOpen(false)}>
          {list.map((n) => (
            <NoteCard key={n.id} view={n} highlight={focus === n.id} onToast={setToast} />
          ))}
        </NotesSheet>
      )}
      <Toast text={toast} />
    </div>
  )
}

function NotesSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/30" />
      <div className="relative flex max-h-[90vh] w-full flex-col rounded-t-2xl bg-card shadow-xl" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-muted-foreground/30" />
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 rounded-md p-2 text-muted-foreground hover:bg-muted">
            <X size={18} />
          </button>
        </div>
        <div className="flex flex-col gap-2.5 overflow-y-auto p-3">{children}</div>
      </div>
    </div>
  )
}

function RecordNotes({ place, id, label, marker }: { place: string; id: string; label: string; marker: ReactNode }) {
  const { notes } = useNotes(place, id)
  const wanted = useWantedNote()
  const [toast, setToast] = useToast()
  const [asks, setAsks] = useState<{ text: string; done_for: string[]; times: number }[] | null>(null)
  const [asking, setAsking] = useState(false)
  useMarkRead(notes, true)
  const empty = notes !== null && notes.length === 0
  useEffect(() => {
    if (!empty || asks) return
    intelApi.asks(place).then(setAsks).catch(() => setAsks([]))
  }, [empty, asks, place])
  const ask = async (text: string) => {
    setAsking(true)
    try {
      await intelApi.ask({ place, record_id: id, record_label: label, text })
      setToast('Asked. You can leave — you’ll get a notification when it’s ready.')
      notesChanged()
    } catch (e) {
      setToast(e instanceof IntelApiError ? e.message : 'That did not work. Try again in a moment.')
    } finally {
      setAsking(false)
    }
  }
  return (
    <section className="space-y-2">
      {marker}
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><AgentMark size={14} /> Notes from MetaBuilder</h3>
        {notes && notes.length > 0 && <span className="text-[11px] text-muted-foreground">{notes.length}</span>}
      </div>
      {(notes ?? []).map((n) => (
        <NoteCard key={n.id} view={n} highlight={wanted === n.id} onToast={setToast} />
      ))}
      {empty && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            No notes on {label} yet. {(asks ?? []).length > 0 ? 'Asks the team made for others — one tap does the same here.' : 'Ask the agent anything about it in the chat.'}
          </p>
          {(asks ?? []).slice(0, 3).map((s) => (
            <button
              key={s.text}
              type="button"
              disabled={asking}
              onClick={() => void ask(s.text)}
              className="flex min-h-[44px] w-full items-center gap-2 rounded-lg border border-dashed border-primary/40 bg-primary/5 px-3 text-left text-[13px] text-primary hover:bg-primary/10 disabled:opacity-60"
            >
              <Plus size={14} className="shrink-0" />
              <span className="min-w-0 flex-1">{s.text}</span>
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {s.done_for.length > 0 ? `done for ${s.done_for[0]}${s.done_for.length > 1 ? ` +${s.done_for.length - 1}` : ''}` : s.times > 1 ? `asked ${s.times}×` : 'asked before'}
              </span>
            </button>
          ))}
        </div>
      )}
      <Toast text={toast} />
    </section>
  )
}
