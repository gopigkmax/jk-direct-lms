/**
 * Light or dark: chosen in Settings → Appearance and kept on this device (localStorage), so it is
 * there before the page paints — a little script in the root layout puts `.dark` on <html> first
 * thing. "Match device" follows the phone's or computer's own setting, live.
 */
export const THEMES = ['light', 'dark', 'system'] as const
export type ThemeChoice = (typeof THEMES)[number]

export const THEME_STORAGE_KEY = 'jk:theme'

export function parseTheme(value: unknown): ThemeChoice {
  return THEMES.includes(value as ThemeChoice) ? (value as ThemeChoice) : 'light'
}

/** Whether a choice means dark right now, given the device's own preference. */
export function isDark(choice: ThemeChoice, deviceDark: boolean): boolean {
  return choice === 'dark' || (choice === 'system' && deviceDark)
}

/**
 * Runs in <head> before anything paints (no flash of the light page). Kept tiny and
 * dependency-free; must agree with parseTheme/isDark above.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark')}catch(e){}})()`
