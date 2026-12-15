'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import type { ThemeChoice } from '@/modules/theme/domain/theme'
import { card } from '@/components/app-shell/module-ui'
import { cn } from '@/lib/utils'
import { chooseTheme, useThemeChoice } from './use-theme-choice'

const LOOKS: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'Auto', icon: Monitor },
]

/** Settings → Appearance: a Light / Dark / Auto switch. Kept on this device. */
export function AppearancePicker() {
  const choice = useThemeChoice()
  const at = LOOKS.findIndex((l) => l.value === choice)
  return (
    <div className={cn(card, 'flex items-center justify-between gap-3 p-3 max-sm:flex-col max-sm:items-stretch sm:p-4')}>
      <span className="text-[15px] font-semibold max-sm:hidden">Theme</span>
      <div role="radiogroup" aria-label="Theme" className="relative grid w-full shrink-0 grid-cols-3 rounded-full bg-[var(--jk-track)] p-1 sm:w-72">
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
            className={cn('relative flex h-9 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold transition-colors duration-300', l.value === choice ? 'text-on-night' : 'text-fg-2 hover:text-fg')}
          >
            <l.icon className="size-4" aria-hidden />
            {l.label}
          </button>
        ))}
      </div>
    </div>
  )
}
