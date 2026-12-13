'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, RotateCcw, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isBlankRight, splitAtBlank } from '@/modules/mentorship/domain/blank-answer'
import { inLanguage, LanguageToggle, useStudyLanguage } from '@/components/study-language'
import type { MlText } from '@/modules/mentorship/domain/bilingual'

interface RQ {
  id: string
  dayNumber: number
  kind: 'blank' | 'choice'
  text: string
  answer: string | null
  acceptedAnswers: string[]
  options: string[]
  correctIndex: number
  explanation: string | null
  ml?: MlText
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/**
 * Questions missed in earlier days come back by themselves: fill the blank (or pick), see right/wrong at once.
 * The server marks them again when the round is finished, and the ones answered right leave the list.
 */
export function RevisionCard({ questions }: { questions: RQ[] }) {
  const [started, setStarted] = useState(false)
  const [i, setI] = useState(0)
  const [given, setGiven] = useState<Record<string, string | number>>({})
  const [typing, setTyping] = useState('')
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const [language, chooseLanguage] = useStudyLanguage()

  if (questions.length === 0) return null
  const done = i >= questions.length
  const q = questions[i]
  const shown = q ? q.id in checked : false
  const right = (x: RQ, v: string | number | undefined) => (x.kind === 'blank' ? typeof v === 'string' && isBlankRight(v, x.answer ?? '', x.acceptedAnswers) : v === x.correctIndex)

  function answer(v: string | number) {
    setGiven((g) => ({ ...g, [q.id]: v }))
    setChecked((c) => ({ ...c, [q.id]: right(q, v) }))
  }

  async function finish() {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/smart-topics/revision', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers: given }) })
      if (!res.ok) throw new Error()
    } catch {
      setSaving(false)
      return setError('Could not save. Check your connection and tap Finish again.')
    }
    setSaving(false)
    setStarted(false)
    setI(0)
    setGiven({})
    setChecked({})
    router.refresh()
  }

  if (!started) {
    return (
      <section className="flex flex-col gap-3 rounded-3xl bg-surface p-5 shadow-soft sm:flex-row sm:items-center">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-night text-on-night">
          <RotateCcw className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">Quick revision</h2>
          <p className="text-sm text-[#5f6178]">
            {questions.length} {questions.length === 1 ? 'question' : 'questions'} you missed earlier.
          </p>
        </div>
        <button type="button" onClick={() => setStarted(true)} className="pill-btn pill-btn-yellow justify-center">
          Revise now
        </button>
      </section>
    )
  }

  if (done) {
    const got = questions.filter((x) => checked[x.id]).length
    return (
      <section className="rounded-3xl bg-surface p-6 text-center shadow-soft">
        <h2 className="text-xl font-semibold">Revision done</h2>
        <p className="mt-1 text-sm text-[#5f6178]">
          You got <b className="st-num text-[#14153b]">{got}</b> of <b className="st-num text-[#14153b]">{questions.length}</b> right.{' '}
          {got === questions.length ? 'They won’t come back.' : 'The ones you got right won’t come back; the rest will.'}
        </p>
        <button type="button" onClick={finish} disabled={saving} className="pill-btn pill-btn-yellow mt-4 disabled:opacity-60">
          {saving ? 'Saving…' : 'Finish'}
        </button>
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      </section>
    )
  }

  const view = inLanguage(q, language)
  const inMl = language === 'ml' && Boolean(q.ml)
  const { before, after } = splitAtBlank(view.text)
  return (
    <section className="rounded-3xl bg-surface p-5 shadow-soft">
      <div className="flex min-h-10 items-center justify-between gap-3">
        <p className="text-[11px] font-semibold text-[#5B6BC0]">
          From day {q.dayNumber} · {i + 1} of {questions.length}
        </p>
        {questions.some((x) => x.ml) && <LanguageToggle value={language} onChange={chooseLanguage} label="Question language" />}
      </div>
      {q.kind === 'blank' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!shown && typing.trim()) answer(typing)
          }}
          className="mt-2"
        >
          <p className="text-base leading-[2.2] font-bold">
            {before}
            {shown ? (
              <b className="rounded bg-emerald-100 px-1.5 text-emerald-900">{q.answer}</b>
            ) : (
              <input
                autoFocus
                enterKeyHint="done"
                autoCapitalize="off"
                spellCheck={false}
                value={typing}
                onChange={(e) => setTyping(e.target.value)}
                aria-label="Your answer for the blank"
                autoComplete="off"
                maxLength={120}
                placeholder="type here"
                className="mx-1 inline-block h-9 w-40 max-w-full rounded-lg border-b-[3px] border-[#5B6BC0] bg-[#EEF0F8] px-2 align-middle text-base font-semibold focus:border-[#f2b705] focus:bg-[#FFF6DC] focus:outline-none"
              />
            )}
            {after}
          </p>
          {!shown && (
            <button type="submit" onMouseDown={(e) => e.preventDefault()} disabled={!typing.trim()} className="pill-btn mt-3 disabled:opacity-50">
              Check
            </button>
          )}
          {shown && !checked[q.id] && (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-red-700">
              <X className="size-4" aria-hidden /> You wrote <s>{String(given[q.id])}</s>
            </p>
          )}
          {shown && checked[q.id] && (
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
              <Check className="size-4" aria-hidden /> Right
            </p>
          )}
        </form>
      ) : (
        <div lang={inMl ? 'ml' : 'en'} className={cn(inMl && 'ml')}>
          <p className="mt-2 font-semibold leading-snug">{view.text}</p>
          <div className="mt-3 space-y-2">
            {view.options.map((o, oi) => {
              const isRight = shown && oi === q.correctIndex
              const isWrong = shown && given[q.id] === oi && oi !== q.correctIndex
              return (
                <button
                  key={oi}
                  type="button"
                  disabled={shown}
                  onClick={() => answer(oi)}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm',
                    !shown && 'border-[#E6E8F0] bg-surface hover:border-[#14153b]',
                    isRight && 'border-emerald-600 bg-emerald-50 text-emerald-950',
                    isWrong && 'border-red-500 bg-red-50 text-red-950',
                    shown && !isRight && !isWrong && 'border-transparent bg-[#F7F8FB]',
                  )}
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#EEF0F5] text-xs font-bold">
                    {isRight ? <Check className="size-3.5" aria-label="Correct answer" /> : isWrong ? <X className="size-3.5" aria-label="Your answer" /> : LETTERS[oi]}
                  </span>
                  {o}
                </button>
              )
            })}
          </div>
        </div>
      )}
      {shown && (
        <>
          {view.explanation && <p className={cn('mt-3 rounded-xl bg-[#F7F8FB] p-3 text-sm', inMl && 'ml')}>{view.explanation}</p>}
          <button
            type="button"
            autoFocus
            onClick={() => {
              setTyping('')
              setI((v) => v + 1)
            }}
            className="pill-btn mt-4"
          >
            {i + 1 === questions.length ? 'See result' : 'Next'}
          </button>
        </>
      )}
    </section>
  )
}
