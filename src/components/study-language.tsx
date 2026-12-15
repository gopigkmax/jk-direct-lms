'use client'

import { useSyncExternalStore } from 'react'
import { cn } from '@/lib/utils'
import { noteLanguage, NOTE_LANGUAGE_NAME, type NoteLanguage } from '@/modules/mentorship/domain/note-language'
import type { MlText } from '@/modules/mentorship/domain/bilingual'

/**
 * English or Malayalam: one choice for a student's notes, quizzes and exams, remembered in this browser.
 * The questions are the same in both, with the options in the same order, so switching keeps the answers.
 */
const LANGUAGE_KEY = 'st-notes-language'
const listeners = new Set<() => void>()
const listen = (onChange: () => void) => {
  listeners.add(onChange)
  return () => void listeners.delete(onChange)
}
/** What was last picked here, kept for the session even where storage is blocked. */
let picked: NoteLanguage | null = null
const read = (): NoteLanguage => {
  if (picked) return picked
  try {
    return noteLanguage(window.localStorage.getItem(LANGUAGE_KEY))
  } catch {
    return 'en'
  }
}

function choose(language: NoteLanguage) {
  picked = language
  try {
    window.localStorage.setItem(LANGUAGE_KEY, language)
  } catch {
    /* storage blocked: the choice lasts for this visit */
  }
  listeners.forEach((l) => l())
}

export function useStudyLanguage(): [NoteLanguage, (language: NoteLanguage) => void] {
  return [useSyncExternalStore(listen, read, () => 'en' as const), choose]
}

/** The question as it reads in the chosen language: English wherever there is no Malayalam. */
export function inLanguage<T extends { text: string; options: string[]; explanation?: string | null; ml?: MlText }>(q: T, language: NoteLanguage): T {
  if (language !== 'ml' || !q.ml) return q
  // An explanation that is being held back stays held back.
  return { ...q, text: q.ml.text, options: q.ml.options, ...(q.explanation ? { explanation: q.ml.explanation ?? q.explanation } : {}) }
}

const SHORT_NAME: Record<NoteLanguage, { short: string; long: string }> = { en: { short: 'EN', long: 'English' }, ml: { short: 'മല', long: 'മലയാളം' } }

/**
 * The English / Malayalam switch. It is on every notes, quiz and exam screen for everyone; `available` lists the
 * languages this content actually has, and a language it lacks stays visible but dimmed and can't be picked.
 */
export function LanguageToggle({ value, onChange, dark, compact, label = 'Language', available }: { value: NoteLanguage; onChange: (l: NoteLanguage) => void; dark?: boolean; compact?: boolean; label?: string; available?: readonly NoteLanguage[] }) {
  return (
    <span role="group" aria-label={label} className={cn('flex h-10 shrink-0 items-center rounded-full p-0.5 shadow-sm', dark ? 'bg-white/10' : 'bg-white/95 ring-1 ring-[#e5e9f0] backdrop-blur')}>
      {(['en', 'ml'] as const).map((l) => {
        const off = available ? !available.includes(l) : false
        return (
        <button
          key={l}
          type="button"
          aria-pressed={value === l}
          aria-label={NOTE_LANGUAGE_NAME[l]}
          disabled={off}
          title={off ? `${NOTE_LANGUAGE_NAME[l]} is not available here yet` : undefined}
          onClick={() => onChange(l)}
          className={cn('flex h-9 min-w-9 items-center justify-center rounded-full px-2.5 text-xs font-bold transition-colors', value === l ? 'bg-[#1e3a8a] text-white' : dark ? 'text-white/80' : 'text-[#1a1f2b] hover:bg-[#e9eefa]', off && 'cursor-not-allowed opacity-40 hover:bg-transparent')}
        >
          {compact ? (
            SHORT_NAME[l].short
          ) : (
            <>
              <span className="sm:hidden">{SHORT_NAME[l].short}</span>
              <span className="hidden sm:inline">{SHORT_NAME[l].long}</span>
            </>
          )}
        </button>
        )
      })}
    </span>
  )
}

/** The switch for a set of questions: always shown; Malayalam is dimmed where no question has it. */
export function QuestionLanguageToggle({ hasMl, dark, compact }: { hasMl: boolean; dark?: boolean; compact?: boolean }) {
  const [language, choose] = useStudyLanguage()
  return <LanguageToggle value={hasMl ? language : 'en'} onChange={choose} label="Question language" available={hasMl ? undefined : ['en']} dark={dark} compact={compact} />
}
