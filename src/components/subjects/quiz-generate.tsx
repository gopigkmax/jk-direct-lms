'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Sparkles, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type Mode = 'draft' | 'practice'
const DIFFS = [
  { v: 'easy', label: 'Easy' },
  { v: 'medium', label: 'Medium' },
  { v: 'hard', label: 'Hard' },
] as const
const COUNTS: Record<Mode, number[]> = { draft: [5, 10, 15, 20, 25], practice: [5, 10] }
const select = 'h-10 w-full rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-[#14153b] focus:ring-2 focus:ring-[#14153b]/10'

/**
 * Make a quiz from notes with AI. Staff ('draft') get an unpublished quiz to check;
 * students ('practice') get a private quiz to take straight away.
 */
export function GenerateQuiz({
  mode,
  subjectKey,
  notes,
  leftToday,
}: {
  mode: Mode
  subjectKey: string
  /** One note (on a note's page) or a list to pick from. */
  notes: { id: string; title: string }[]
  /** Practice only: how many more the student may make today. */
  leftToday?: number
}) {
  const [noteId, setNoteId] = useState(notes[0]?.id ?? '')
  const [count, setCount] = useState(mode === 'draft' ? 10 : 5)
  const [difficulty, setDifficulty] = useState<(typeof DIFFS)[number]['v']>('medium')
  const [language, setLanguage] = useState(subjectKey === 'malayalam' ? 'ml' : 'en')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const out = mode === 'practice' && leftToday === 0

  async function go() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/subjects/notes/${noteId}/${mode === 'draft' ? 'draft-quiz' : 'practice-quiz'}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ count, difficulty, language }),
      })
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string }
      if (res.status === 503) throw new Error('AI is not set up yet.')
      if (!res.ok || !data.id) throw new Error(data.error ?? 'Could not make the quiz. Try again.')
      router.push(`/subjects/${subjectKey}/quizzes/${data.id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not make the quiz')
      setBusy(false)
    }
  }

  if (notes.length === 0) return null
  return (
    <div className="overflow-hidden rounded-[20px] bg-white ring-1 ring-[#ece6d6]">
      <div className="flex items-center gap-2.5 bg-linear-to-r from-[#14153b] to-[#2a2c6b] px-4 py-3 text-white">
        <span className="flex size-8 items-center justify-center rounded-xl bg-[#f2b705] text-[#14153b]">
          <Sparkles className="size-4" aria-hidden />
        </span>
        <p className="flex-1 text-sm font-bold">{mode === 'draft' ? 'Draft a quiz with AI' : 'Practice quiz with AI'}</p>
        {mode === 'practice' && leftToday !== undefined && (
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">{leftToday} left today</span>
        )}
      </div>
      <div className="space-y-3 p-4">
        {notes.length > 1 && (
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-muted-foreground">From notes</span>
            <select value={noteId} onChange={(e) => setNoteId(e.target.value)} className={select} disabled={busy}>
              {notes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className={cn('grid gap-3', mode === 'draft' ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-muted-foreground">Questions</span>
            <select value={count} onChange={(e) => setCount(Number(e.target.value))} className={select} disabled={busy}>
              {COUNTS[mode].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1">
            <span className="text-xs font-semibold text-muted-foreground">Level</span>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label="Level">
              {DIFFS.map((d) => (
                <button
                  key={d.v}
                  type="button"
                  role="radio"
                  aria-checked={difficulty === d.v}
                  disabled={busy}
                  onClick={() => setDifficulty(d.v)}
                  className={cn('h-8 rounded-lg text-xs font-bold transition', difficulty === d.v ? 'bg-white text-foreground shadow-sm' : 'text-muted-foreground')}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          {mode === 'draft' && (
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-muted-foreground">Language</span>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className={select} disabled={busy}>
                <option value="en">English</option>
                <option value="ml">മലയാളം</option>
              </select>
            </label>
          )}
        </div>
        <button
          type="button"
          onClick={go}
          disabled={busy || out || !noteId}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#f2b705] px-4 text-sm font-bold text-[#14153b] disabled:opacity-60 sm:w-auto"
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
          {busy ? 'Reading the notes… up to a minute' : out ? 'Come back tomorrow' : mode === 'draft' ? 'Draft quiz' : 'Make my quiz'}
        </button>
        {mode === 'draft' && <p className="text-xs text-muted-foreground">Saved as a draft. Check every answer before publishing.</p>}
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

/** A student removes one of their practice quizzes. */
export function DeletePracticeQuiz({ quizId, backHref }: { quizId: string; backHref: string }) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        const res = await fetch(`/api/subjects/practice/${quizId}`, { method: 'DELETE' })
        if (res.ok) router.push(backHref)
        else setBusy(false)
      }}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-semibold text-muted-foreground hover:text-red-600"
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />} Remove
    </button>
  )
}
