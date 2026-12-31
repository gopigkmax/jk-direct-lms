import Link from 'next/link'
import { cn } from '@/lib/utils'

/*
 * The Porcelain look: the pieces Home, Smart Topics and Tasks are all built from — a white card with a
 * soft lift, a tinted icon beside each title, the green banner with its drawn book, a ring, a small
 * chart and a podium. Accents are the --pc-* variables (globals.css); tints are mixed from them, so
 * the same markup works in both themes.
 */

export const PC = { em: 'var(--pc-em)', tan: 'var(--pc-tan)', tanInk: 'var(--pc-tan-ink)', rose: 'var(--pc-rose)', sky: 'var(--pc-sky)' } as const

export const tint = (color: string, pct = 14) => `color-mix(in srgb, ${color} ${pct}%, transparent)`

/** A Material Symbols Rounded glyph. A new name must also go into the icon_names list in app/layout.tsx. */
export function Sym({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn('sym', className)}>
      {name}
    </span>
  )
}

export const card = 'rounded-[1.75rem] bg-surface shadow-soft'

const pill = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold whitespace-nowrap transition hover:opacity-85 disabled:opacity-60'
export const btnDark = cn(pill, 'bg-night text-on-night')
/** The one orange button: the screen's main action. */
export const btnMain = cn(pill, 'bg-[var(--pc-tan)] text-[color:var(--pc-on-color)]')
/** On the green banner. */
export const btnGhost = cn(pill, 'border border-white/30 bg-white/15 text-white')
/** A quiet button tinted with its card's colour (pass the tint as style). */
export const btnSoft = cn(pill, 'text-fg')

export function CardTitle({ icon, color, title, right }: { icon: React.ReactNode; color: string; title: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl max-sm:size-7 max-sm:rounded-lg" style={{ background: tint(color), color }}>
        {icon}
      </span>
      <h2 className="min-w-0 flex-1 truncate text-base font-bold max-sm:text-sm">{title}</h2>
      {right}
    </div>
  )
}

export function Donut({ pct, color, children, className }: { pct: number; color: string; children: React.ReactNode; className?: string }) {
  const r = 52
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(100, pct))
  return (
    <span className={cn('relative inline-flex aspect-square items-center justify-center', className)}>
      <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={r} fill="none" stroke={tint(color, 16)} strokeWidth="12" />
        {p > 0 && <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(c * p) / 100} ${c}`} />}
      </svg>
      <span className="max-w-[66%] text-center leading-tight text-balance">{children}</span>
    </span>
  )
}

/** A smooth line with a soft fill, over the values given (oldest first). */
export function AreaChart({ values, color, label, className }: { values: number[]; color: string; label: string; className?: string }) {
  const W = 440
  const H = 100
  const max = Math.max(1, ...values)
  const x = (i: number) => (i * W) / Math.max(1, values.length - 1)
  const y = (v: number) => H - (v / max) * (H - 8)
  let d = `M0 ${y(values[0] ?? 0)}`
  for (let i = 1; i < values.length; i++) d += ` C${x(i - 0.5)} ${y(values[i - 1])} ${x(i - 0.5)} ${y(values[i])} ${x(i)} ${y(values[i])}`
  return (
    <svg role="img" aria-label={label} viewBox={`-4 -6 ${W + 8} ${H + 12}`} preserveAspectRatio="none" className={cn('w-full', className)}>
      <path d={`${d} L${W} ${H} L0 ${H}Z`} fill={tint(color, 18)} />
      <path d={d} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** An open book with a pencil, drawn in place so it is always sharp. */
function BookArt({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="40 20 320 300" preserveAspectRatio="xMaxYMax meet" className={className}>
      <circle cx="220" cy="180" r="140" fill="#fff" opacity=".07" />
      <circle cx="220" cy="180" r="100" fill="#fff" opacity=".07" />
      <ellipse cx="205" cy="298" rx="128" ry="16" fill="#000" opacity=".22" />
      <path d="M75 110c45-22 92-18 130 8v165c-38-24-85-28-130-8z" fill="#fff" />
      <path d="M335 110c-45-22-92-18-130 8v165c38-24 85-28 130-8z" fill="#f5f8ff" />
      <path d="M205 118v165" stroke="#ccdcfc" strokeWidth="3" />
      {[0, 1, 2, 3, 4].map((k) => (
        <g key={k} fill="none" strokeWidth="7" strokeLinecap="round">
          <path d={`M96 ${142 + k * 24}c30-10 60-8 88 5`} stroke={k === 1 ? '#f2b705' : '#c7d2e8'} />
          <path d={`M226 ${147 + k * 24}c28-13 58-15 88-5`} stroke={k === 3 ? 'var(--pc-em)' : '#c7d2e8'} />
        </g>
      ))}
      <g transform="rotate(38 300 80)">
        <rect x="286" y="20" width="26" height="110" rx="5" fill="#ffc53d" />
        <rect x="286" y="20" width="26" height="22" rx="5" fill="#f0507b" />
        <path d="M286 130h26l-13 28z" fill="#f4d3ad" />
        <path d="M293 145h12l-6 13z" fill="#3b2a1a" />
      </g>
      <circle cx="84" cy="62" r="26" fill="#f2b705" />
      <path d="M72 62l9 9 16-18" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M190 40l6 17 17 6-17 6-6 17-6-17-17-6 17-6z" fill="#ffd97a" />
      <circle cx="142" cy="78" r="7" fill="#bbd0fd" />
    </svg>
  )
}

/** The green banner that leads each screen: what it is, its title, a few facts and the actions. */
export function Banner({ flag, eyebrow, title, sub, facts, actions, className }: {
  /** A short notice above the greeting. */
  flag?: React.ReactNode
  eyebrow: React.ReactNode
  title: React.ReactNode
  sub?: React.ReactNode
  facts?: { icon: React.ReactNode; text: string }[]
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn('relative isolate flex min-h-0 flex-col overflow-hidden rounded-[1.9rem] p-5 text-white [--gap:clamp(0.375rem,calc((100dvh_-_640px)/12),1.25rem)] max-sm:rounded-[1.25rem] max-sm:p-4 sm:px-9 sm:py-[clamp(1.25rem,calc((100dvh_-_640px)/6),2.25rem)]', className)} style={{ background: 'linear-gradient(120deg,#0a1a3f,#1e3a8a)' }}>
      <BookArt className="pointer-events-none absolute right-0 bottom-0 -z-10 hidden h-full w-[42%] sm:block" />
      <div className="flex min-h-0 flex-1 flex-col sm:max-w-[62%]">
        {flag}
        <p className="text-[17px] leading-6 font-semibold text-[#ceddfc] max-sm:text-[13px] max-sm:leading-5">{eyebrow}</p>
        {/* The heading and its facts sit in the middle, apart from the greeting above and the buttons below. */}
        <div className="flex min-h-0 flex-1 flex-col justify-center py-[var(--gap)] max-sm:py-3">
          <h1 className="line-clamp-3 text-2xl leading-[1.18] font-extrabold tracking-[-0.015em] [overflow-wrap:anywhere] max-sm:line-clamp-2 max-sm:text-[1.2rem] max-sm:leading-snug sm:text-[2.2rem] xl:line-clamp-2">{title}</h1>
          {sub && <p className="mt-[var(--gap)] text-sm font-medium text-[#e7eefe] max-sm:mt-1 max-sm:line-clamp-1 max-sm:text-xs sm:text-base">{sub}</p>}
          {facts && facts.length > 0 && (
            <ul className="mt-[calc(var(--gap)*1.5)] flex flex-wrap gap-2.5 text-[13px] font-semibold max-sm:mt-2.5 max-sm:gap-1.5 max-sm:text-[11px]">
              {facts.map((f) => (
                <li key={f.text} className="flex h-8 items-center gap-2 rounded-full bg-white/10 pr-3.5 pl-3 max-sm:h-7 max-sm:gap-1.5 max-sm:pr-2.5 max-sm:pl-2">
                  <span className="flex size-5 items-center justify-center text-[#ffd97a]">{f.icon}</span>
                  <span className="leading-none whitespace-nowrap">{f.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3 max-sm:gap-2 max-sm:[&>*]:min-h-9 max-sm:[&>*]:flex-1 max-sm:[&>*]:justify-center max-sm:[&>*]:px-2.5 max-sm:[&>*]:text-xs max-sm:[&_.sym]:hidden">{actions}</div>}
      </div>
    </section>
  )
}

export interface PodiumPerson {
  name: string
  value: string
}

const STEP = [
  { place: 1, color: '#f2b705', height: '100%' },
  { place: 2, color: '#8ea3c2', height: '74%' },
  { place: 3, color: '#e8875a', height: '58%' },
]

/** The top three on steps: second, first, third. */
export function Podium({ people }: { people: PodiumPerson[] }) {
  const order = [1, 0, 2].filter((i) => people[i])
  return (
    <ol className="flex min-h-0 flex-1 items-stretch gap-3">
      {order.map((i) => (
        <li key={i} className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-[color:var(--pc-on-color)]" style={{ background: STEP[i].color }}>
            {people[i].name.trim()[0]?.toUpperCase()}
          </span>
          <span className="max-w-full shrink-0 truncate text-xs font-bold">{people[i].name}</span>
          <span className="flex min-h-8 w-full items-center justify-center rounded-t-xl rounded-b-md text-sm font-extrabold tabular-nums" style={{ height: `calc((100% - 3.5rem) * ${parseInt(STEP[i].height) / 100})`, background: tint(STEP[i].color, 32) }}>
            {people[i].value}
          </span>
        </li>
      ))}
    </ol>
  )
}

export function TextLink({ href, color, children }: { href: string; color: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="-my-2 shrink-0 py-2 text-xs font-extrabold hover:underline" style={{ color }}>
      {children}
    </Link>
  )
}
