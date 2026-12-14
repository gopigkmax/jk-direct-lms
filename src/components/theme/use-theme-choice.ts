'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { isDark, parseTheme, THEME_STORAGE_KEY, type ThemeChoice } from '@/modules/theme/domain/theme'

/** The look chosen on this device, shared by every switch for it (Settings → Appearance, the account menu). */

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

export function chooseTheme(choice: ThemeChoice) {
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

export function useThemeChoice(): ThemeChoice {
  const choice = useSyncExternalStore(subscribe, read, () => 'light' as ThemeChoice)

  // "Match device" follows the device live, e.g. when the phone switches to dark at sunset.
  useEffect(() => {
    if (choice !== 'system') return
    const mq = matchMedia(DEVICE_DARK)
    const onChange = () => apply('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [choice])

  return choice
}
