import { describe, expect, it } from 'vitest'
import { isDark, parseTheme, THEME_BOOT_SCRIPT } from './theme'

describe('theme choice', () => {
  it('reads only the three choices, light otherwise', () => {
    expect(parseTheme('dark')).toBe('dark')
    expect(parseTheme('system')).toBe('system')
    expect(parseTheme(null)).toBe('light')
    expect(parseTheme('purple')).toBe('light')
  })

  it('is dark for dark, and for "match device" only on a dark device', () => {
    expect(isDark('dark', false)).toBe(true)
    expect(isDark('system', true)).toBe(true)
    expect(isDark('system', false)).toBe(false)
    expect(isDark('light', true)).toBe(false)
  })

  it('the boot script applies the same rule before the page paints', () => {
    for (const [stored, deviceDark, expected] of [
      ['dark', false, true],
      ['system', true, true],
      ['system', false, false],
      ['light', true, false],
      [null, true, false],
    ] as const) {
      const classes = new Set<string>()
      const scope = {
        localStorage: { getItem: () => stored },
        matchMedia: () => ({ matches: deviceDark }),
        document: { documentElement: { classList: { add: (c: string) => classes.add(c) } } },
      }
      new Function('localStorage', 'matchMedia', 'document', THEME_BOOT_SCRIPT)(scope.localStorage, scope.matchMedia, scope.document)
      expect(classes.has('dark')).toBe(expected)
    }
  })
})
