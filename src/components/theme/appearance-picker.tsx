'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import type { ThemeChoice } from '@/modules/theme/domain/theme'
import { card } from '@/components/app-shell/module-ui'
import { cn } from '@/lib/utils'
import { chooseTheme, useThemeChoice } from './use-theme-choice'

const LOOKS: { value: ThemeChoice; label: string; sub: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', sub: 'Bright, for the daytime.', icon: Sun },
  { value: 'dark', label: 'Dark', sub: 'Easy on the eyes at night.', icon: Moon },
  { value: 'system', label: 'Auto', sub: 'Follows your phone or computer.', icon: Monitor },
]

/** Settings → Appearance: a Light / Dark / Auto switch. Kept on this device. */
export function AppearancePicker() {
  const choice = useThemeChoice()
  const at = LOOKS.findIndex((l) => l.value === choice)
  const current = LOOKS[at]!
  return (
    <div className={cn(card, 'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between')}>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold">Theme</span>
        <span className="block text-xs text-muted-foreground">{current.sub}</span>
      </span>
      <div role="radiogroup" aria-label="Theme" className="relative grid w-full shrink-0 grid-cols-3 rounded-full bg-[var(--jk-track)] p-1 sm:w-80">
        {/* The thumb that slides to the chosen look. */}
        <span
          aria-hidden
          className="absolute top-1 bottom-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-night transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ transform: `translateX(${at * 100}%)` }}
        />
        {LOOKS.map((l) => (
          <button
            key={l.value}
            type="button"
            role="radio"
            aria-checked={l.value === choice}
            onClick={() => chooseTheme(l.value)}
            className={cn('relative flex h-10 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold transition-colors duration-300', l.value === choice ? 'text-on-night' : 'text-fg-2 hover:text-fg')}
          >
            <l.icon className="size-4" aria-hidden />
            {l.label}
          </button>
        ))}
      </div>
    </div>
  )
}
