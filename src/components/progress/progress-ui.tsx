import Link from 'next/link'
import { ArrowRight, TrendDown, TrendUp } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { card } from '@/components/app-shell/module-ui'
import type { ConsistencyMark } from '@/modules/mentorship/domain/analysis'

/*
 * The Progress page's pieces. One colour does the work: the app's blue (#1e3a8a), light for the past and
 * dark for the latest. Rose means missed, gold means today; each always comes with its words.
 */

const BLUE = 'var(--pc-em)'
const TRACK = 'var(--jk-track)'

/** A card that fades up into place; `i` staggers it. */
export function Panel({ i = 0, className, children }: { i?: number; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn(card, 'pg-in min-w-0 p-4 max-sm:p-3 sm:p-5', className)} style={{ '--i': i } as React.CSSProperties}>
      {children}
    </section>
  )
}

/** A panel heading: title, a quiet line under it, and something small on the right. */
export function PanelHead({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
        {sub && <p className="mt-0.5 text-[12.5px] text-[#606774]">{sub}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  )
}

/** A small "more" link at the foot of a panel. */
export function MoreLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="group mt-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-[#1b3380] hover:text-[#0a1a3f]">
      {children}
      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" weight="bold" aria-hidden />
    </Link>
  )
}

/** Up or down since the time before, in points. */
export function TrendChip({ value }: { value: number | null }) {
  if (value === null || value === 0) return null
  const up = value > 0
  const Icon = up ? TrendUp : TrendDown
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold tabular-nums', up ? 'bg-[#dfe5f5] text-[#1b3380]' : 'bg-[#fde8ee] text-[#c72f5a]')}>
      <Icon className="size-3.5" weight="bold" aria-hidden />
      {up ? '+' : '−'}
      {Math.abs(Math.round(value))} pts
    </span>
  )
}

/** The overall reading, 0–100, as a ring drawn in. */
export function ScoreRing({ value, colour }: { value: number | null; colour: string }) {
  const r = 54
  const c = 2 * Math.PI * r
  const v = value === null ? 0 : Math.max(0, Math.min(100, value))
  return (
    <div className="relative size-[118px] shrink-0 max-sm:size-[84px]">
      <svg viewBox="0 0 132 132" className="size-full -rotate-90" role="img" aria-label={value === null ? 'No overall score yet' : `Overall ${Math.round(v)} out of 100`}>
        <circle cx="66" cy="66" r={r} fill="none" stroke={TRACK} strokeWidth="12" />
        {value !== null && (
          <circle
            cx="66"
            cy="66"
            r={r}
            fill="none"
            stroke={colour}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v / 100)}
            className="pg-ring"
            style={{ '--len': `${c}px` } as React.CSSProperties}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[32px] leading-none max-sm:text-2xl font-semibold tracking-[-0.01em] tabular-nums">{value === null ? '–' : Math.round(v)}</span>
        <span className="mt-1 text-[11px] font-bold text-[#898f9c]">of 100</span>
      </div>
    </div>
  )
}

/** One headline figure: icon tile, number, label and (for a share) a thin bar. */
export function StatTile({ icon: Icon, value, label, pct, tint }: { icon: React.ElementType; value: React.ReactNode; label: string; pct?: number | null; tint: string }) {
  return (
    <div className="rounded-2xl bg-[#f4f8f6] p-3.5 ring-1 ring-[#ebeef4] max-sm:rounded-xl max-sm:p-2">
      <div className="flex items-center gap-2">
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', tint)}>
          <Icon className="size-[18px]" weight="duotone" aria-hidden />
        </span>
        <span className="truncate text-[12px] font-bold text-[#606774]">{label}</span>
      </div>
      <p className="mt-2.5 text-[24px] leading-none max-sm:mt-1 max-sm:text-lg font-semibold tracking-[-0.01em] tabular-nums">{value}</p>
      {pct !== undefined && (
        <span className="mt-2.5 block h-1.5 overflow-hidden max-sm:mt-1.5 rounded-full bg-[#e5e9f0]">
          <span className="block h-full rounded-full bg-[#1e3a8a] transition-[width] duration-700" style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%` }} />
        </span>
      )}
    </div>
  )
}

const MARK = {
  done: { cls: 'bg-[#1e3a8a]', label: 'Done' },
  missed: { cls: 'bg-[#f0507b]', label: 'Missed' },
  today: { cls: 'bg-surface ring-2 ring-[#f2b705] ring-inset', label: 'Today' },
} as const

/** The last fortnight, one capsule a day, with a legend so colour is never the only clue. */
export function DayStrip({ recent }: { recent: { dayNumber: number; mark: ConsistencyMark }[] }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] font-bold text-[#898f9c]">Last {recent.length} days</p>
        <div className="flex items-center gap-3 text-[11.5px] font-semibold text-[#606774]">
          {(['done', 'missed', 'today'] as const).map((m) => (
            <span key={m} className="inline-flex items-center gap-1.5">
              <span className={cn('size-2.5 rounded-full', MARK[m].cls)} aria-hidden />
              {MARK[m].label}
            </span>
          ))}
        </div>
      </div>
      <ol className="mt-2.5 flex gap-1 sm:gap-1.5">
        {recent.map((d) => (
          <li key={d.dayNumber} className="group relative flex-1">
            <span className={cn('block h-7 rounded-md transition-transform group-hover:-translate-y-0.5', MARK[d.mark].cls)} aria-label={`Day ${d.dayNumber}: ${MARK[d.mark].label}`} />
            <Tip>
              Day {d.dayNumber} · {MARK[d.mark].label}
            </Tip>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** A hover label above a mark. */
function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 rounded-lg bg-night px-2 py-1 text-[11px] font-bold whitespace-nowrap text-on-night opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
      {children}
    </span>
  )
}

/** A share over time as a line: one labelled point each, the latest in tangerine. */
export function TrendLine({ points, label }: { points: { label: string; pct: number }[]; label: string }) {
  const x = (i: number) => ((i + 0.5) / points.length) * 100
  const y = (pct: number) => 100 - Math.max(0, Math.min(100, pct))
  const line = points.map((p, i) => `${x(i)},${y(p.pct)}`).join(' ')
  return (
    <div role="img" aria-label={`${label}: ${points.map((p) => `${p.label} ${p.pct}%`).join(', ')}.`}>
      <div className="relative mt-6 mb-3 h-24">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
          {[0, 50, 100].map((g) => (
            <line key={g} x1="0" x2="100" y1={g} y2={g} stroke={TRACK} strokeWidth="1" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          ))}
          {points.length > 1 && (
            <>
              <polygon points={`${x(0)},100 ${line} ${x(points.length - 1)},100`} fill={BLUE} opacity="0.1" />
              <polyline points={line} fill="none" stroke={BLUE} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </>
          )}
        </svg>
        {points.map((p, i) => {
          const last = i === points.length - 1
          return (
            <span key={i} className="absolute -translate-x-1/2 translate-y-1/2" style={{ left: `${x(i)}%`, bottom: `${100 - y(p.pct)}%` }}>
              <span className={cn('block size-3.5 rounded-full border-[3px] border-surface', last ? 'bg-[#f2b705]' : 'bg-[#1e3a8a]')} />
              <b className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-[11px] whitespace-nowrap tabular-nums">{p.pct}%</b>
            </span>
          )
        })}
      </div>
      <div className="flex" aria-hidden>
        {points.map((p, i) => (
          <span key={i} className="flex-1 text-center text-[10px] font-semibold text-[#898f9c]">
            {p.label}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Before there is anything to draw: faint sample bars behind a short line. */
export function ChartPlaceholder({ icon: Icon, title, sub }: { icon: React.ElementType; title: string; sub: string }) {
  const ghost = [38, 62, 48, 74, 56, 82]
  return (
    <div className="relative">
      <div className="flex h-36 items-end gap-3 px-2 opacity-60 max-sm:hidden" aria-hidden>
        {ghost.map((h, i) => (
          <span key={i} className="flex-1 rounded-t-[6px] bg-[repeating-linear-gradient(135deg,#ebeef4_0_6px,#F6F7FA_6px_12px)]" style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="absolute inset-0 flex items-center justify-center max-sm:static">
        <EmptyNote icon={Icon} title={title} sub={sub} />
      </div>
    </div>
  )
}

/** A short empty state: icon, one line, one quieter line. */
export function EmptyNote({ icon: Icon, title, sub, action }: { icon: React.ElementType; title: string; sub: string; action?: React.ReactNode }) {
  return (
    <div className="flex max-w-xs flex-col items-center rounded-2xl bg-surface px-5 py-4 text-center backdrop-blur-[2px] max-sm:px-2 max-sm:py-1">
      <span className="flex size-11 items-center justify-center rounded-full bg-[#e9eefa] text-[#1b3380] max-sm:hidden">
        <Icon className="size-[22px]" weight="duotone" aria-hidden />
      </span>
      <p className="mt-2.5 text-[14.5px] font-semibold max-sm:mt-0">{title}</p>
      <p className="mt-0.5 text-[12.5px] leading-snug text-[#606774]">{sub}</p>
      {action}
    </div>
  )
}

/** Done against missed, as a ring with a small gap between the two. */
export function SplitRing({ done, missed }: { done: number; missed: number }) {
  const r = 44
  const c = 2 * Math.PI * r
  const total = done + missed
  const gap = total > 0 && done > 0 && missed > 0 ? 4 : 0
  const doneLen = total ? (done / total) * c : 0
  const arc = (len: number, start: number, colour: string) =>
    len > gap ? (
      <circle cx="56" cy="56" r={r} fill="none" stroke={colour} strokeWidth="11" strokeDasharray={`${len - gap} ${c - len + gap}`} strokeDashoffset={-start} />
    ) : null
  return (
    <div className="relative size-[120px] shrink-0">
      <svg viewBox="0 0 112 112" className="size-full -rotate-90" role="img" aria-label={total ? `${done} done, ${missed} missed` : 'No tasks yet'}>
        <circle cx="56" cy="56" r={r} fill="none" stroke={TRACK} strokeWidth="11" />
        {arc(doneLen, 0, 'var(--pc-em)')}
        {arc(c - doneLen, doneLen, '#f0507b')}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[26px] leading-none font-semibold tabular-nums">{total ? `${Math.round((done / total) * 100)}%` : '–'}</span>
        <span className="mt-1 text-[11px] font-bold text-[#898f9c]">done</span>
      </div>
    </div>
  )
}

/** A row with a name, a value and a bar under it. */
export function BarRow({ href, dot, name, meta, pct }: { href?: string; dot: string; name: React.ReactNode; meta?: React.ReactNode; pct: number }) {
  const body = (
    <>
      <span className="flex items-center gap-2.5">
        <span className={cn('size-2.5 shrink-0 rounded-full', dot)} aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{name}</span>
        {meta && <span className="text-[12px] font-semibold text-[#898f9c] tabular-nums">{meta}</span>}
        <span className="w-11 text-right text-[14px] font-semibold tabular-nums">{pct}%</span>
      </span>
      <span className="mt-2 block h-2 overflow-hidden rounded-full bg-[#ebeef4]">
        <span className={cn('block h-full rounded-full', dot)} style={{ width: `${Math.max(2, pct)}%` }} />
      </span>
    </>
  )
  const cls = 'block rounded-xl px-3 py-2.5 transition-colors'
  return href ? (
    <Link href={href} className={cn(cls, 'hover:bg-[#f4f8f6]')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}
