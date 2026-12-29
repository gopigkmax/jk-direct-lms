'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Loader2, Pencil, Save, Trash2 } from 'lucide-react'
import { Err, dark, plural, soft } from '@/components/advanced-topics/shared'
import { QuestionDialog, editIconBtn, type EditedQuestion } from '@/components/exam-papers/question-editor'
import { cn } from '@/lib/utils'

export type DraftQuestion = EditedQuestion & { /** The file did not mark the answer, so the AI chose it. */ checkAnswer?: boolean }

/** State kept in this browser tab, so a reload does not lose questions that were read but not saved yet. */
export function useKept<T>(key: string): [T | null, (next: T | null | ((now: T | null) => T | null)) => void] {
  const [value, setValue] = useState<T | null>(null)
  const latest = useRef<T | null>(null)
  useEffect(() => {
    // After hydration, so server and browser agree first.
    const t = setTimeout(() => {
      try {
        const kept = sessionStorage.getItem(key)
        if (kept && latest.current === null) {
          latest.current = JSON.parse(kept) as T
          setValue(latest.current)
        }
      } catch {
        /* storage blocked */
      }
    }, 0)
    return () => clearTimeout(t)
  }, [key])
  const set = useCallback(
    (next: T | null | ((now: T | null) => T | null)) => {
      const v = typeof next === 'function' ? (next as (now: T | null) => T | null)(latest.current) : next
      latest.current = v
      // Written here, not in the state update: that never runs once the person has gone to another page.
      try {
        if (v === null) sessionStorage.removeItem(key)
        else sessionStorage.setItem(key, JSON.stringify(v))
      } catch {
        /* storage blocked or full */
      }
      setValue(v)
    },
    [key],
  )
  return [value, set]
}

/**
 * Questions just read from a file and not saved yet: Save on top, then each question to correct or take out.
 * The list scrolls under the buttons, so Save is always in sight.
 */
export function DraftQuestions({ name, questions, onChange, onSave, onDiscard, children }: { /** The file they came from. */ name: string; questions: DraftQuestion[]; onChange: (q: DraftQuestion[]) => void; /** Throw an Error to show its message. */ onSave: () => Promise<void>; onDiscard: () => void; /** Shown under the buttons (a topic's name). */ children?: React.ReactNode }) {
  const [editing, setEditing] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await onSave()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.')
      setSaving(false)
    }
  }
  const discard = () => {
    if (window.confirm(`Throw away ${plural(questions.length, 'question')} read from “${name}”? To get them back, upload the file again.`)) onDiscard()
  }

  return (
    <section aria-label="Questions to save" className="overflow-hidden rounded-2xl border-2 border-[#f2b705] bg-surface">
      <div className="space-y-3 bg-[#fff8e0] p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 basis-40">
            <p className="text-base font-extrabold text-[#0a1a3f]">{plural(questions.length, 'question')} · not saved yet</p>
            <p className="truncate text-xs font-semibold text-[#49505d]">{name}</p>
          </div>
          <div className="flex gap-2 max-sm:w-full">
            <button type="button" onClick={save} disabled={saving || questions.length === 0} className={cn(dark, 'max-sm:flex-1')}>
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
              {saving ? 'Saving…' : 'Save questions'}
            </button>
            <button type="button" onClick={discard} disabled={saving} className={cn(soft, 'bg-white text-red-700')}>
              Discard
            </button>
          </div>
        </div>
        {children}
        <Err error={error} />
      </div>
      <ol className="max-h-[60dvh] divide-y divide-[#ebeef4] overflow-y-auto">
        {questions.map((q, i) => (
          <li key={i} className="flex items-start gap-3 p-3">
            <span className="mt-0.5 flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-[#1e3a8a] px-1 text-xs font-extrabold text-white tabular-nums">{i + 1}</span>
            <div className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
              <p className="font-semibold">{q.text}</p>
              <ul className="mt-1.5 grid gap-1 text-xs sm:grid-cols-2">
                {q.options.map((o, oi) => (
                  <li key={oi} className={cn('flex items-start gap-1 rounded-md px-2 py-1', oi === q.correctIndex ? 'bg-emerald-50 font-bold text-emerald-800' : 'bg-[#f4f6fb]')}>
                    {'ABCDEF'[oi]}. {o}
                    {oi === q.correctIndex && <Check className="ml-auto size-3.5 shrink-0" aria-label="Right answer" />}
                  </li>
                ))}
              </ul>
              {q.checkAnswer && <span className="mt-1.5 inline-block rounded-full bg-[#fff1bf] px-2 py-0.5 text-[11px] font-bold text-[#0a1a3f]">Please check: the AI chose this answer</span>}
            </div>
            <span className="flex shrink-0 max-sm:flex-col">
              <button type="button" disabled={saving} onClick={() => setEditing(i)} className={editIconBtn} aria-label={`Edit question ${i + 1}`}>
                <Pencil className="size-4" aria-hidden />
              </button>
              <button type="button" disabled={saving} onClick={() => onChange(questions.filter((_, j) => j !== i))} className={cn(editIconBtn, 'text-red-600')} aria-label={`Remove question ${i + 1}`}>
                <Trash2 className="size-4" aria-hidden />
              </button>
            </span>
          </li>
        ))}
      </ol>
      {editing !== null && questions[editing] && (
        <QuestionDialog
          question={questions[editing]}
          onClose={() => setEditing(null)}
          onSave={(q) => {
            if (new Set(q.options.map((o) => o.toLowerCase())).size !== q.options.length) throw new Error('The options must all be different.')
            // Looked at by a person now, so the "please check" mark goes.
            onChange(questions.map((x, j) => (j === editing ? { ...q, checkAnswer: false } : x)))
          }}
        />
      )}
    </section>
  )
}
