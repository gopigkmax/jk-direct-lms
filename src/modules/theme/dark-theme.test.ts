import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildDarkCss, darkColour, DARK, ruleFor, toLch, hexToRgb } from './domain/dark-palette'
import { darkThemeSource } from './infrastructure/scan'

const L = (hex: string) => toLch(hexToRgb(hex)).l

describe('dark colours keep their job', () => {
  it('turns surfaces into the dark surfaces', () => {
    expect(darkColour('#ffffff', 'bg')).toBe(DARK.card)
    expect(darkColour('#fbf5e8', 'bg')).toBe(DARK.page)
    expect(darkColour('#eef0f5', 'bg')).toBe(DARK.well)
  })

  it('turns pale tints into deep tints of the same hue', () => {
    const gold = darkColour('#fff2d4', 'bg')
    expect(L(gold)).toBeLessThan(0.4)
    expect(Math.abs(toLch(hexToRgb(gold)).h - toLch(hexToRgb('#fff2d4')).h)).toBeLessThan(15)
  })

  it('turns dark ink light, and leaves strong colours alone', () => {
    expect(darkColour('#14153b', 'text')).toBe(DARK.ink)
    expect(L(darkColour('#c2412d', 'text'))).toBeGreaterThan(0.65)
    expect(darkColour('#f2b705', 'bg')).toBe('#f2b705')
    expect(darkColour('#2757b8', 'bg')).toBe('#2757b8')
  })

  it('keeps white text and white glass on navy as they are', () => {
    expect(ruleFor('text-white', {})?.css).toBe('.dark .text-white{color:#ffffff}')
    expect(ruleFor('bg-white/10', {})?.css).toBe('.dark .bg-white\\/10{background-color:rgb(255 255 255 / 0.1)}')
  })

  it('writes variants and card hairlines', () => {
    expect(ruleFor('hover:bg-[#eef0f5]', {})?.css).toBe(`.dark .hover\\:bg-\\[\\#eef0f5\\]:hover{background-color:${DARK.well}}`)
    expect(ruleFor('shadow-[0_0_0_1px_#e6e8f0]', {})?.css).toBe(`.dark .shadow-\\[0_0_0_1px_\\#e6e8f0\\]{--tw-shadow:0 0 0 1px ${DARK.line}}`)
  })

  it('keeps navy text navy on gold', () => {
    expect(buildDarkCss(['bg-[#f2b705]', 'text-[#14153b]'], {}).css).toContain('.dark .bg-\\[\\#f2b705\\] .text-\\[\\#14153b\\]{color:#14153b}')
  })
})

describe('src/app/dark-theme.css', () => {
  it('is up to date with the colour classes in src/ (run `npm run gen:dark-theme`)', async () => {
    const root = process.cwd()
    const [{ css, unknown }, onDisk] = await Promise.all([darkThemeSource(root), readFile(path.join(root, 'src/app/dark-theme.css'), 'utf8')])
    expect(unknown).toEqual([])
    expect(onDisk.replace(/\r\n/g, '\n')).toBe(css)
  })
})
