/**
 * DARK MODE, worked out from the light design — never drawn twice.
 *
 * The app colours its screens with Tailwind classes that name fixed colours (`bg-white`,
 * `text-[#14153b]`, `hover:bg-[#eef0f5]` …). Dark mode leaves every one of those classes where it is
 * and changes only what each colour turns into under `<html class="dark">`: this module decides
 * that, and `scripts/gen-dark-theme.ts` writes the result to `src/app/dark-theme.css`.
 *
 * The rule of thumb: a colour keeps its JOB, not its value.
 *   - surfaces (white cards, cream page, grey wells) become the dark navy surfaces;
 *   - pale tints (gold-soft, rose-soft …) become deep tints of the same hue;
 *   - dark ink (navy text, grey text) becomes light ink of the same hue;
 *   - hairlines become dark hairlines;
 *   - strong colours (gold, the blues on buttons, reds, greens) stay as they are;
 *   - the navy of headers and banners stays navy, a shade lifted so it still reads on the page.
 *
 * Pure: colour maths and strings, no I/O.
 */

/** What a colour is doing, from the utility that uses it. */
export type Role = 'bg' | 'text' | 'line' | 'paint'

/** The dark mode surfaces. Named so hand-written CSS (globals.css) uses the same ones. */
export const DARK = {
  page: '#0e0f26',
  card: '#181a3a',
  well: '#13142e',
  raised: '#20234a',
  line: '#2b2e5a',
  ink: '#ecedf7',
  ink2: '#a7aac6',
  ink3: '#8589ad',
  navy: '#222457',
  blueSoft: '#262b57',
} as const

/** The signed-in app's dark greys (Porcelain), matching the variables in globals.css. */
const PORCELAIN = { well: '#151922', raised: '#232a39', track: '#262d3c', line: '#2e3646' } as const

/** The light colours whose dark twin is chosen by hand; everything else is worked out. */
const BY_HAND: Record<Role, Record<string, string>> = {
  bg: {
    '#ffffff': DARK.card,
    '#fffdf5': DARK.card,
    '#fbf6e8': DARK.page,
    '#fbf5e8': DARK.page,
    '#eef0f8': DARK.blueSoft,
    '#14153b': DARK.navy,
    '#000000': '#000000',
    // Navy would vanish on a dark card: lifted, still dark enough for white text.
    '#1e3a8a': '#3b62c4',
    '#1b3380': '#34549f',
    // Porcelain's pale greens: green-grey surfaces, not the navy ones.
    '#e9eefa': PORCELAIN.raised,
    '#f1f6f4': PORCELAIN.well,
    '#f4f8f6': PORCELAIN.well,
    '#f8fbfa': PORCELAIN.well,
    '#ebeef4': PORCELAIN.track,
    '#e5e9f0': PORCELAIN.track,
  },
  text: {
    '#14153b': DARK.ink,
    '#5f6178': DARK.ink2,
    '#8a8a9c': DARK.ink3,
    '#ffffff': '#ffffff',
  },
  line: {
    '#ffffff': DARK.card,
    '#f0f2f8': PORCELAIN.line,
    '#ebeef4': PORCELAIN.line,
    '#e8ecf3': PORCELAIN.line,
    '#e5e9f0': PORCELAIN.line,
    '#d9dde6': PORCELAIN.line,
  },
  paint: {
    '#ffffff': DARK.card,
    '#14153b': DARK.ink,
  },
}

// ── colour maths (OKLCH) ────────────────────────────────────────────────────

type Rgb = [number, number, number]
export interface Lch {
  l: number
  c: number
  h: number
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)

export function hexToRgb(hex: string): Rgb {
  let h = hex.replace('#', '').toLowerCase()
  if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((x) => x + x).join('')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb
}

export function rgbToHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')
}

export function toLch(rgb: Rgb): Lch {
  const [r, g, b] = rgb.map(toLinear)
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 }
}

function lchToRgbRaw({ l, c, h }: Lch): Rgb {
  const a = c * Math.cos((h * Math.PI) / 180)
  const b = c * Math.sin((h * Math.PI) / 180)
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    toGamma(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
    toGamma(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
    toGamma(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
  ]
}

/** Back to sRGB, giving up chroma (never lightness or hue) until it fits. */
export function fromLch(lch: Lch): string {
  let c = lch.c
  for (let i = 0; i < 40; i++) {
    const rgb = lchToRgbRaw({ ...lch, c })
    if (rgb.every((v) => v >= -0.001 && v <= 1.001)) return rgbToHex(rgb)
    c *= 0.9
  }
  return rgbToHex(lchToRgbRaw({ ...lch, c: 0 }))
}

/** Tailwind's own palette is written in oklch(); read "oklch(57.7% 0.245 27.325)" as a hex. */
export function oklchToHex(css: string): string {
  const m = css.match(/oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+|none)/)
  if (!m) throw new Error(`Not an oklch() colour: ${css}`)
  return fromLch({ l: Number(m[1]) / 100, c: Number(m[2]), h: m[3] === 'none' ? 0 : Number(m[3]) })
}

// ── the rule ────────────────────────────────────────────────────────────────

const NEUTRAL = 0.0125

/** The dark-mode twin of one light-mode colour, for the job it is doing. */
export function darkColour(hex: string, role: Role): string {
  const key = hexToRgb(hex) && rgbToHex(hexToRgb(hex))
  const hand = BY_HAND[role][key]
  if (hand) return hand
  const { l, c, h } = toLch(hexToRgb(key))

  if (role === 'bg' || (role === 'paint' && l > 0.85)) {
    if (l >= 0.985 && c < NEUTRAL) return DARK.card // white-ish surface
    if (l > 0.88 && c > 0.09) return key // bright light colour (the gold sheen) keeps its look
    if (l > 0.88) return c < NEUTRAL ? DARK.well : fromLch({ l: 0.31, c: Math.min(Math.max(c * 1.2, 0.04), 0.07), h }) // grey well · pale tint → deep tint
    if (l > 0.6) return c < 0.07 ? fromLch({ l: 0.42, c: c * 0.9, h }) : key // pale bar · strong light colour (gold) stays
    if (l < 0.35) return fromLch({ l: l + 0.07, c, h }) // navy: lifted a shade
    return key // strong colour
  }
  if (role === 'text' || role === 'paint') {
    if (l >= 0.6) return key
    return fromLch({ l: 0.97 - 0.45 * l, c: Math.min(c, 0.16), h })
  }
  // line
  if (l > 0.8) return c < 0.02 ? DARK.line : fromLch({ l: 0.33, c: Math.min(c * 1.5, 0.06), h })
  if (l < 0.35) return fromLch({ l: 0.55, c: Math.min(c, 0.08), h })
  return key
}

// ── classes → CSS ───────────────────────────────────────────────────────────

/** Utility prefix → the CSS it sets, and the colour's job. */
const UTILITIES: Record<string, { role: Role; decl: (v: string) => string; child?: string }> = {
  bg: { role: 'bg', decl: (v) => `background-color:${v}` },
  from: { role: 'bg', decl: (v) => `--tw-gradient-from:${v}` },
  via: { role: 'bg', decl: (v) => `--tw-gradient-via:${v}` },
  to: { role: 'bg', decl: (v) => `--tw-gradient-to:${v}` },
  text: { role: 'text', decl: (v) => `color:${v}` },
  decoration: { role: 'text', decl: (v) => `text-decoration-color:${v}` },
  caret: { role: 'text', decl: (v) => `caret-color:${v}` },
  border: { role: 'line', decl: (v) => `border-color:${v}` },
  'border-t': { role: 'line', decl: (v) => `border-top-color:${v}` },
  'border-b': { role: 'line', decl: (v) => `border-bottom-color:${v}` },
  'border-l': { role: 'line', decl: (v) => `border-left-color:${v}` },
  'border-r': { role: 'line', decl: (v) => `border-right-color:${v}` },
  'border-x': { role: 'line', decl: (v) => `border-left-color:${v};border-right-color:${v}` },
  'border-y': { role: 'line', decl: (v) => `border-top-color:${v};border-bottom-color:${v}` },
  ring: { role: 'line', decl: (v) => `--tw-ring-color:${v}` },
  outline: { role: 'line', decl: (v) => `outline-color:${v}` },
  divide: { role: 'line', decl: (v) => `border-color:${v}`, child: ' > :not(:last-child)' },
  fill: { role: 'paint', decl: (v) => `fill:${v}` },
  stroke: { role: 'paint', decl: (v) => `stroke:${v}` },
}

const NAMED_FAMILIES = 'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone'
const UTILITY_KEYS = Object.keys(UTILITIES).sort((a, b) => b.length - a.length).join('|')
/** variants: · utility · colour · /alpha */
export const COLOUR_CLASS = new RegExp(
  `^((?:[a-z0-9\\-\\[\\]=_.()&>*@]+:)*)(${UTILITY_KEYS})-(\\[#[0-9a-fA-F]{3,8}\\]|white|black|(?:${NAMED_FAMILIES})-(?:50|[1-9]00|950))(?:/(\\d{1,3}|\\[[\\d.]+\\]))?$`,
)

/** An arbitrary shadow that names a colour by hex. */
export const SHADOW_CLASS = /^((?:[a-z0-9\-[\]=_.()&>*@]+:)*)shadow-\[([^\s\]]*#[0-9a-fA-F]{3,8}[^\s\]]*)\]$/

/** A gradient written as an arbitrary background (`bg-[linear-gradient(135deg,#fff6dc_0%,…)]`). */
export const GRADIENT_CLASS = /^((?:[a-z0-9\-[\]=_.()&>*@]+:)*)bg-\[((?:repeating-)?(?:linear|radial|conic)-gradient\([^\s]*#[0-9a-fA-F]{3,8}[^\s]*\))\]$/

/** How each variant this app uses becomes a selector. Order matters for the cascade: later wins. */
const VARIANTS: { name: RegExp; weight: number; wrap: (sel: string) => { sel: string; media?: string } }[] = [
  { name: /^(sm|md|lg|xl|2xl)$/, weight: 1, wrap: (sel) => ({ sel }) }, // media added below
  { name: /^min-\[(\d+px)\]$/, weight: 1, wrap: (sel) => ({ sel }) },
  { name: /^backdrop$/, weight: 2, wrap: (sel) => ({ sel: `${sel}::backdrop` }) },
  { name: /^placeholder$/, weight: 2, wrap: (sel) => ({ sel: `${sel}::placeholder` }) },
  { name: /^group-open$/, weight: 3, wrap: (sel) => ({ sel: `.dark .group[open] ${sel.replace(/^\.dark /, '')}` }) },
  { name: /^group-hover$/, weight: 4, wrap: (sel) => ({ sel: `.dark .group:hover ${sel.replace(/^\.dark /, '')}` }) },
  { name: /^hover$/, weight: 4, wrap: (sel) => ({ sel: `${sel}:hover` }) },
  { name: /^focus-within$/, weight: 5, wrap: (sel) => ({ sel: `${sel}:focus-within` }) },
  { name: /^focus$/, weight: 5, wrap: (sel) => ({ sel: `${sel}:focus` }) },
  { name: /^focus-visible$/, weight: 5, wrap: (sel) => ({ sel: `${sel}:focus-visible` }) },
  { name: /^active$/, weight: 6, wrap: (sel) => ({ sel: `${sel}:active` }) },
  { name: /^disabled$/, weight: 6, wrap: (sel) => ({ sel: `${sel}:disabled` }) },
]
const BREAKPOINT: Record<string, string> = { sm: '40rem', md: '48rem', lg: '64rem', xl: '80rem', '2xl': '96rem' }

/** CSS.escape for a class name (Node has no CSS.escape). */
export const escapeClass = (cls: string) => cls.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`)

const alphaOf = (a: string | undefined) => (a === undefined ? 1 : a.startsWith('[') ? Number(a.slice(1, -1)) : Number(a) / 100)

function withAlpha(hex: string, alpha: number): string {
  if (alpha >= 1) return hex
  const [r, g, b] = hexToRgb(hex).map((v) => Math.round(v * 255))
  return `rgb(${r} ${g} ${b} / ${+alpha.toFixed(3)})`
}

export interface Rule {
  cls: string
  weight: number
  media?: string
  css: string
}

/**
 * The dark rule for one class, or null when it isn't a colour class or uses a variant this file
 * doesn't know (`unknown` collects those so the generator can say so).
 * `named` maps Tailwind's own colour names (red-600 …) to hex.
 */
export function ruleFor(cls: string, named: Record<string, string>, unknown?: Set<string>): Rule | null {
  const shadow = cls.match(SHADOW_CLASS)
  if (shadow) {
    // A card's hairline ring is drawn as a shadow (`shadow-[0_0_0_1px_#e6e8f0,…]`): its colours are lines.
    const value = shadow[2].replace(/_/g, ' ').replace(/#[0-9a-fA-F]{3,8}/g, (hex) => darkColour(hex, 'line'))
    return place(cls, shadow[1], `--tw-shadow:${value}`, '', unknown)
  }
  const gradient = cls.match(GRADIENT_CLASS)
  if (gradient) {
    // Its colours are surfaces: pale washes become deep ones, gold and navy keep their look.
    const value = gradient[2].replace(/_/g, ' ').replace(/#[0-9a-fA-F]{3,8}/g, (hex) => darkColour(hex, 'bg'))
    return place(cls, gradient[1], `background-image:${value}`, '', unknown)
  }
  const m = cls.match(COLOUR_CLASS)
  if (!m) return null
  const [, variantPart, utility, colourPart, alphaPart] = m
  const util = UTILITIES[utility]
  const light = colourPart.startsWith('[') ? colourPart.slice(1, -1) : colourPart === 'white' ? '#ffffff' : colourPart === 'black' ? '#000000' : named[colourPart]
  if (!light) return null
  const alpha = alphaOf(alphaPart)
  const { l } = toLch(hexToRgb(light))

  let dark: string
  if (colourPart === 'white' && (alpha < 0.6 || util.role === 'text')) dark = light // white glass on navy, white text: unchanged
  else if (alpha < 0.5 && l < 0.35) dark = '#ffffff' // a faint navy wash on white → a faint light wash on navy
  else dark = darkColour(light, util.role)
  const rule = place(cls, variantPart, util.decl(withAlpha(dark, alpha)), util.child ?? '', unknown)
  // A gradient clipped to text (the name in Home's greeting) is ink, not a surface: it turns light.
  if (rule && util.role === 'bg' && utility !== 'bg' && !variantPart) {
    rule.css += `\n.dark .bg-clip-text.${escapeClass(cls)}{${util.decl(withAlpha(darkColour(light, 'text'), alpha))}}`
  }
  return rule
}

/** The selector (and media query) for a class with its variants, holding `decl`. */
function place(cls: string, variantPart: string, decl: string, child: string, unknown?: Set<string>): Rule | null {
  let sel = `.dark .${escapeClass(cls)}`
  let media: string | undefined
  let weight = 0
  const variants = variantPart ? variantPart.slice(0, -1).split(':') : []
  for (const v of variants) {
    const known = VARIANTS.find((x) => x.name.test(v))
    if (!known) {
      unknown?.add(cls)
      return null
    }
    weight = Math.max(weight, known.weight)
    const bp = BREAKPOINT[v] ?? v.match(/^min-\[(\d+px)\]$/)?.[1]
    if (bp) media = `(width >= ${bp})`
    else sel = known.wrap(sel).sel
  }
  return { cls, weight, media, css: `${sel}${child}{${decl}}` }
}

/**
 * Ink kept dark where it sits on a colour that stays light in dark mode (navy text on a gold
 * button, a gold badge): without this it would flip to light ink on gold.
 */
export function keepInkOnLight(classes: Iterable<string>, named: Record<string, string>): string[] {
  const lightBgs: string[] = []
  const darkInks: string[] = []
  for (const cls of classes) {
    const m = cls.match(COLOUR_CLASS)
    if (!m || m[1] || m[4]) continue // base, opaque classes only
    const hex = m[3].startsWith('[') ? m[3].slice(1, -1) : m[3] === 'white' ? '#ffffff' : m[3] === 'black' ? '#000000' : named[m[3]]
    if (!hex) continue
    const { l } = toLch(hexToRgb(hex))
    if (m[2] === 'bg' && hex.toLowerCase() !== '#ffffff' && toLch(hexToRgb(darkColour(hex, 'bg'))).l > 0.7) lightBgs.push(cls)
    if (m[2] === 'text' && l < 0.45) darkInks.push(cls)
  }
  const out: string[] = []
  for (const bg of lightBgs.sort()) {
    for (const ink of darkInks.sort()) {
      const hex = ink.match(COLOUR_CLASS)![3]
      const value = hex.startsWith('[') ? hex.slice(1, -1) : named[hex]
      const b = `.dark .${escapeClass(bg)}`
      const i = `.${escapeClass(ink)}`
      out.push(`${b}${i},${b} ${i}{color:${value}}`)
    }
  }
  return out
}

/** The whole generated stylesheet for the classes found in the source. */
export function buildDarkCss(classes: Iterable<string>, named: Record<string, string>): { css: string; unknown: string[] } {
  const unique = [...new Set(classes)].sort()
  const unknown = new Set<string>()
  const rules = unique.map((c) => ruleFor(c, named, unknown)).filter((r): r is Rule => r !== null)
  rules.sort((a, b) => a.weight - b.weight || (a.media ? 1 : 0) - (b.media ? 1 : 0) || a.cls.localeCompare(b.cls))
  const lines: string[] = []
  for (const r of rules) lines.push(r.media ? `@media ${r.media}{${r.css}}` : r.css)
  lines.push('/* navy ink kept on colours that stay light */', ...keepInkOnLight(unique, named))
  return {
    css: `/* GENERATED by scripts/gen-dark-theme.ts from the colour classes in src/ — do not edit.\n   Run \`npm run gen:dark-theme\` after adding a colour class. The rules: src/modules/theme/domain/dark-palette.ts */\n${lines.join('\n')}\n`,
    unknown: [...unknown].sort(),
  }
}

/** Every colour class in a piece of source code. */
export function colourClassesIn(source: string): string[] {
  // Not split on commas or brackets: a shadow class carries both (`shadow-[0_0_0_1px_#e6e8f0,…rgba(…)]`).
  return source.split(/[\s"'`{};]+/).filter((t) => COLOUR_CLASS.test(t) || SHADOW_CLASS.test(t) || GRADIENT_CLASS.test(t))
}
