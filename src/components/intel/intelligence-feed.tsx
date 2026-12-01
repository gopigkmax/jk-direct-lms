'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AgentMark, NoteCard } from './note-card'
import { MetaBuilderMark } from './metabuilder-mark'
import { Toast, useToast, useWantedNote } from './agent-notes'
import { intelApi, notesChanged, placeLink, type NoteView } from '@/modules/intel/client/intel-client'
import { useNotes } from '@/modules/intel/client/use-notes'

type Filter = 'all' | 'mine' | 'shared' | 'repeating' | string

/**
 * MetaBuilder Intelligence: every note the agent has left in this app that this person
 * may see — the same notes the pages show, all together. Nothing here is its own data.
 */
export function IntelligenceFeed() {
  const q = useNotes()
  const wanted = useWantedNote()
  const [filter, setFilter] = useState<Filter>('all')
  const [toast, setToast] = useToast()
  const notes = useMemo(() => q.notes ?? [], [q.notes])
  const loaded = q.notes !== null

  const places = useMemo(() => {
    const seen = new Map<string, string>()
    for (const n of notes) if (!seen.has(n.note.place)) seen.set(n.note.place, n.note.place_label || n.note.place)
    return [...seen.entries()]
  }, [notes])

  const shown = notes.filter((n) => {
    if (filter === 'all') return true
    if (filter === 'mine') return n.mine
    if (filter === 'shared') return n.note.visibility === 'app'
    if (filter === 'repeating') return Boolean(n.note.repeat)
    return n.note.place === filter
  })
  const fresh = shown.filter((n) => n.unread)
  const earlier = shown.filter((n) => !n.unread)
  const repeating = notes.filter((n) => n.mine && n.note.repeat)

  // Opening the page is looking: what was new is read once it has been shown.
  const seenOnce = useRef(false)
  useEffect(() => {
    if (!loaded || seenOnce.current) return
    seenOnce.current = true
    const unread = notes.filter((n) => n.unread && n.note.state !== 'refreshing')
    // Not cancelled when the list re-reads: this runs once, after a short look.
    if (unread.length) setTimeout(() => void Promise.allSettled(unread.map((n) => intelApi.read(n.id))).then(() => notesChanged()), 4000)
  }, [loaded, notes])

  const [stopping, setStopping] = useState(false)
  const stop = {
    isPending: stopping,
    mutate: async (id: number) => {
      setStopping(true)
      try {
        await intelApi.change(id, 'repeat', { on: false })
        setToast('Stopped repeating — the note stays')
        notesChanged()
      } catch {
        setToast('That did not work. Try again in a moment.')
      } finally {
        setStopping(false)
      }
    },
  }

  const chips: [Filter, string][] = [['all', 'All'], ['mine', 'Mine'], ['shared', 'Shared'], ['repeating', 'Repeating'], ...places]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight"><MetaBuilderMark size={26} /> Intelligence</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Every note the MetaBuilder agent has left in this app — the same notes you see on the pages, all in one place. Ask for one in the chat.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {chips.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`min-h-[36px] rounded-full border px-3 text-sm ${filter === key ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted/60'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!loaded && !q.error && <div className="h-40 animate-pulse rounded-lg bg-muted" />}
      {q.error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{q.error}</p>}
      {loaded && (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 max-w-3xl flex-col gap-2.5">
            {notes.length === 0 && (
              <div className="rounded-lg border border-border bg-card p-6 text-center">
                <div className="mb-2 flex justify-center"><AgentMark size={32} /></div>
                <p className="text-sm font-medium">No notes yet.</p>
                <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
                  Ask the agent something in the chat and say “keep this here” — the answer becomes a note on the page you’re on, and shows up here too.
                </p>
              </div>
            )}
            {notes.length > 0 && shown.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No notes match.</p>}
            <Group title="New since you last looked" notes={fresh} wanted={wanted} onToast={setToast} />
            <Group title={fresh.length ? 'Earlier' : ''} notes={earlier} wanted={wanted} onToast={setToast} />
          </div>
          <aside className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <h2 className="text-base font-semibold">Repeating for you</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Only what you asked to repeat. Everything else is made when you ask.</p>
            {repeating.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">Nothing repeats. On any note, tap Repeat weekly — or say “every Monday” in the chat.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border">
                {repeating.map((n) => (
                  <li key={n.id} className="flex items-center gap-2 py-2 text-xs">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{n.note.title || n.note.asked_text}</span>
                      <span className="text-muted-foreground">{n.note.repeat?.label} · {n.note.record_label || n.note.place_label}</span>
                      {n.note.failure && <span className="block text-amber-800">{n.note.failure.reason}</span>}
                    </span>
                    <button type="button" disabled={stop.isPending} onClick={() => void stop.mutate(n.id)} className="min-h-[32px] shrink-0 rounded-lg px-2 text-[11px] text-muted-foreground hover:text-foreground">
                      Stop
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}
      <Toast text={toast} />
    </div>
  )
}

function Group({ title, notes, wanted, onToast }: { title: string; notes: NoteView[]; wanted: number | null; onToast: (t: string) => void }) {
  if (notes.length === 0) return null
  return (
    <>
      {title && (
        <h2 className="mt-1 flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground after:h-px after:flex-1 after:bg-border">
          {title}
        </h2>
      )}
      {notes.map((n) => (
        <div key={n.id} className="space-y-1">
          <NoteCard view={n} highlight={wanted === n.id} onToast={onToast} />
          {n.note.place !== 'feed' && n.note.place_url && (
            <a href={placeLink(n.note)} className="ml-1 text-[11px] font-medium text-primary hover:underline">
              Open {n.note.record_label || n.note.place_label} ›
            </a>
          )}
        </div>
      ))}
    </>
  )
}
