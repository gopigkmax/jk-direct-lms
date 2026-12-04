'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { isDark, parseTheme, THEME_STORAGE_KEY, type ThemeChoice } from '@/modules/theme/domain/theme'
import { card } from '@/components/app-shell/module-ui'
import { cn } from '@/lib/utils'

const DEVICE_DARK = '(prefers-color-scheme: dark)'
const listeners = new Set<() => void>()

function read(): ThemeChoice {
  try {
    return parseTheme(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'light'
  }
}

function apply(choice: ThemeChoice) {
  document.documentElement.classList.toggle('dark', isDark(choice, matchMedia(DEVICE_DARK).matches))
}

function choose(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, choice)
  } catch {
    /* private mode: still switch for this visit */
  }
  apply(choice)
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

const OPTIONS: { value: ThemeChoice; label: string; sub: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', sub: 'Cream and white', icon: Sun },
  { value: 'dark', label: 'Dark', sub: 'Easy on the eyes at night', icon: Moon },
  { value: 'system', label: 'Match device', sub: 'Follows your phone or computer', icon: Monitor },
]

/** Settings → Appearance: light, dark or match the device. Kept on this device. */
export function AppearancePicker() {
  const choice = useSyncExternalStore(subscribe, read, () => 'light' as ThemeChoice)

  // "Match device" follows the device live, e.g. when the phone switches to dark at sunset.
  useEffect(() => {
    if (choice !== 'system') return
    const mq = matchMedia(DEVICE_DARK)
    const onChange = () => apply('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [choice])

  return (
    <div role="radiogroup" aria-label="Appearance" className="grid gap-3 sm:grid-cols-3">
      {OPTIONS.map((o) => {
        const on = o.value === choice
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => choose(o.value)}
            className={cn(card, 'p-3 text-left transition hover:-translate-y-0.5', on && 'ring-2 ring-[#5B6BC0]')}
          >
            <Preview kind={o.value} />
            <span className="mt-3 flex items-center gap-2.5">
              <o.icon className={cn('size-5 shrink-0', on ? 'text-[#5B6BC0]' : 'text-[#5f6178]')} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-extrabold">{o.label}</span>
                <span className="block text-xs text-muted-foreground">{o.sub}</span>
              </span>
              <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full', on ? 'bg-[#5B6BC0] text-white' : 'ring-2 ring-[#e6e8f0]')}>
                {on && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

const LOOK = {
  light: { page: '#fbf5e8', card: '#ffffff', side: '#14153b', line: '#e6e8f0', blue: '#5b6bc0' },
  dark: { page: '#0e0f26', card: '#181a3a', side: '#0a0b1f', line: '#2b2e5a', blue: '#8592e6' },
}

/** A thumbnail of the app in each look. Fixed colours on purpose: it shows the look, whatever is on now. */
function Preview({ kind }: { kind: ThemeChoice }) {
  return (
    <span className="relative block h-24 overflow-hidden rounded-xl" style={{ boxShadow: '0 0 0 1px var(--jk-line)' }} aria-hidden>
      <Mini c={kind === 'dark' ? LOOK.dark : LOOK.light} />
      {kind === 'system' && <Mini c={LOOK.dark} style={{ clipPath: 'polygon(55% 0, 100% 0, 100% 100%, 45% 100%)' }} />}
    </span>
  )
}

function Mini({ c, style }: { c: (typeof LOOK)['light']; style?: React.CSSProperties }) {
  const box = { background: c.card, boxShadow: `0 0 0 1px ${c.line}` }
  return (
    <span className="absolute inset-0 flex" style={{ background: c.page, ...style }}>
      <span className="w-[26%] px-2 pt-2.5" style={{ background: c.side }}>
        <span className="block h-1.5 rounded-full" style={{ background: '#f2b705' }} />
        <span className="mt-2 block h-1 rounded-full" style={{ background: 'rgba(255,255,255,.3)' }} />
        <span className="mt-1.5 block h-1 rounded-full" style={{ background: 'rgba(255,255,255,.3)' }} />
      </span>
      <span className="flex-1 p-2.5">
        <span className="block h-1.5 w-1/2 rounded-full" style={{ background: c.blue }} />
        <span className="mt-2 flex gap-1.5">
          <span className="h-8 flex-1 rounded-md" style={box} />
          <span className="h-8 flex-1 rounded-md" style={box} />
        </span>
        <span className="mt-1.5 block h-4 rounded-md" style={box} />
      </span>
    </span>
  )
}
