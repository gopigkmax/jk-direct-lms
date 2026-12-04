import Link from 'next/link'
import { ArrowRight, TrendDown, TrendUp } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { card } from '@/components/app-shell/module-ui'
import type { ConsistencyMark } from '@/modules/mentorship/domain/analysis'

/*
 * The Progress page's pieces. One colour does the work: the app's blue (#5B6BC0), light for the past and
 * dark for the latest. Rose means missed, gold means today; each always comes with its words.
 */

const BLUE = '#5B6BC0'
const BLUE_SOFT = 'var(--jk-bar)'
const TRACK = 'var(--jk-track)'

/** A card that fades up into place; `i` staggers it. */
export function Panel({ i = 0, className, children }: { i?: number; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn(card, 'pg-in min-w-0 p-5 sm:p-6', className)} style={{ '--i': i } as React.CSSProperties}>
      {children}
    </section>
  )
}

/** A panel heading: title, a quiet line under it, and something small on the right. */
export function PanelHead({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[17px] font-extrabold tracking-[-0.01em]">{title}</h2>
        {sub && <p className="mt-0.5 text-[12.5px] text-[#6b6d82]">{sub}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  )
}

/** A small "more" link at the foot of a panel. */
export function MoreLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="group mt-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-[#3c4a9e] hover:text-[#2f3b85]">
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
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold tabular-nums', up ? 'bg-[#E2F4EC] text-[#16825d]' : 'bg-[#FDECEE] text-[#b3263a]')}>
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
    <div className="relative size-[148px] shrink-0">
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
        <span className="text-[38px] leading-none font-black tracking-[-0.04em] tabular-nums">{value === null ? '–' : Math.round(v)}</span>
        <span className="mt-1 text-[11px] font-bold tracking-[0.12em] text-[#8a8a9c] uppercase">of 100</span>
      </div>
    </div>
  )
}

/** One headline figure: icon tile, number, label and (for a share) a thin bar. */
export function StatTile({ icon: Icon, value, label, pct, tint }: { icon: React.ElementType; value: React.ReactNode; label: string; pct?: number | null; tint: string }) {
  return (
    <div className="rounded-2xl bg-[#F7F8FC] p-3.5 ring-1 ring-[#EEF0F5]">
      <div className="flex items-center gap-2">
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', tint)}>
          <Icon className="size-[18px]" weight="duotone" aria-hidden />
        </span>
        <span className="truncate text-[12px] font-bold text-[#5f6178]">{label}</span>
      </div>
      <p className="mt-2.5 text-[24px] leading-none font-black tracking-[-0.02em] tabular-nums">{value}</p>
      {pct !== undefined && (
        <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-[#E6E9F1]">
          <span className="block h-full rounded-full bg-[#5B6BC0] transition-[width] duration-700" style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%` }} />
        </span>
      )}
    </div>
  )
}

const MARK = {
  done: { cls: 'bg-[#5B6BC0]', label: 'Done' },
  missed: { cls: 'bg-[#E88A9A]', label: 'Missed' },
  today: { cls: 'bg-white ring-2 ring-[#f2b705] ring-inset', label: 'Today' },
} as const

/** The last fortnight, one capsule a day, with a legend so colour is never the only clue. */
export function DayStrip({ recent }: { recent: { dayNumber: number; mark: ConsistencyMark }[] }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] font-bold tracking-[0.08em] text-[#8a8a9c] uppercase">Last {recent.length} days</p>
        <div className="flex items-center gap-3 text-[11.5px] font-semibold text-[#5f6178]">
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
    <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 rounded-lg bg-[#14153b] px-2 py-1 text-[11px] font-bold whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
      {children}
    </span>
  )
}

/**
 * Weekly exam scores as bars on a 0–100 scale: recessive guides at 50 and 100, the average as a
 * dashed line, the latest bar dark and labelled, the rest light and labelled on hover.
 */
export function ScoreBars({ scores }: { scores: { label: string; pct: number }[] }) {
  const H = 176
  const avg = Math.round(scores.reduce((n, s) => n + s.pct, 0) / scores.length)
  return (
    <div className="flex gap-3" role="img" aria-label={`Weekly exam scores: ${scores.map((s) => `${s.label} ${s.pct}%`).join(', ')}. Average ${avg}%.`}>
      <div className="relative w-8 shrink-0 text-right text-[11px] font-semibold text-[#a0a2b4] tabular-nums" style={{ height: H }} aria-hidden>
        {[100, 50, 0].map((g) => (
          <span key={g} className="absolute right-0 -translate-y-1/2" style={{ top: H - (g / 100) * H }}>
            {g}%
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height: H }}>
          {[100, 50].map((g) => (
            <span key={g} className="absolute inset-x-0 border-t border-dashed border-[#E6E9F1]" style={{ top: H - (g / 100) * H }} aria-hidden />
          ))}
          <span className="absolute inset-x-0 bottom-0 border-t border-[#D9DCE6]" aria-hidden />
          <span className="absolute inset-x-0 z-[1] border-t-2 border-dashed border-[#f2b705]" style={{ top: H - (avg / 100) * H }} aria-hidden>
            <span className="absolute -top-[22px] left-0 rounded-md bg-[#FFF2D4] px-1.5 py-0.5 text-[10.5px] font-extrabold text-[#7a5a00]">Avg {avg}%</span>
          </span>
          <div className="absolute inset-0 flex items-end gap-2 sm:gap-3">
            {scores.map((s, i) => {
              const last = i === scores.length - 1
              return (
                <div key={i} className="group relative flex h-full flex-1 items-end justify-center">
                  <span
                    className="pg-bar block w-full max-w-11 rounded-t-[6px] transition-[filter] group-hover:brightness-95"
                    style={{ height: `${Math.max(3, (s.pct / 100) * H)}px`, background: last ? BLUE : BLUE_SOFT, '--i': i } as React.CSSProperties}
                  />
                  {last ? (
                    <span className="absolute left-1/2 -translate-x-1/2 rounded-md bg-[#14153b] px-1.5 py-0.5 text-[11px] font-extrabold text-white tabular-nums" style={{ bottom: Math.max(3, (s.pct / 100) * H) + 6 }}>
                      {s.pct}%
                    </span>
                  ) : (
                    <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-md bg-[#14153b] px-1.5 py-0.5 text-[11px] font-extrabold text-white tabular-nums opacity-0 transition-opacity group-hover:opacity-100" style={{ bottom: Math.max(3, (s.pct / 100) * H) + 6 }}>
                      {s.pct}%
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <div className="mt-2 flex gap-2 sm:gap-3" aria-hidden>
          {scores.map((s, i) => (
            <span key={i} className={cn('flex-1 truncate text-center text-[11px] font-semibold', i === scores.length - 1 ? 'text-[#14153b]' : 'text-[#8a8a9c]')}>
              {s.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Before there is anything to draw: faint sample bars behind a short line. */
export function ChartPlaceholder({ icon: Icon, title, sub }: { icon: React.ElementType; title: string; sub: string }) {
  const ghost = [38, 62, 48, 74, 56, 82]
  return (
    <div className="relative">
      <div className="flex h-36 items-end gap-3 px-2 opacity-60" aria-hidden>
        {ghost.map((h, i) => (
          <span key={i} className="flex-1 rounded-t-[6px] bg-[repeating-linear-gradient(135deg,#EEF0F5_0_6px,#F6F7FA_6px_12px)]" style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="absolute inset-0 flex items-center justify-center">
        <EmptyNote icon={Icon} title={title} sub={sub} />
      </div>
    </div>
  )
}

/** A short empty state: icon, one line, one quieter line. */
export function EmptyNote({ icon: Icon, title, sub, action }: { icon: React.ElementType; title: string; sub: string; action?: React.ReactNode }) {
  return (
    <div className="flex max-w-xs flex-col items-center rounded-2xl bg-white/90 px-5 py-4 text-center backdrop-blur-[2px]">
      <span className="flex size-11 items-center justify-center rounded-full bg-[#EEF0F8] text-[#3c4a9e]">
        <Icon className="size-[22px]" weight="duotone" aria-hidden />
      </span>
      <p className="mt-2.5 text-[14.5px] font-extrabold">{title}</p>
      <p className="mt-0.5 text-[12.5px] leading-snug text-[#6b6d82]">{sub}</p>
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
        {arc(doneLen, 0, '#5B6BC0')}
        {arc(c - doneLen, doneLen, '#E88A9A')}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[26px] leading-none font-black tabular-nums">{total ? `${Math.round((done / total) * 100)}%` : '–'}</span>
        <span className="mt-1 text-[10.5px] font-bold tracking-[0.1em] text-[#8a8a9c] uppercase">done</span>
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
        {meta && <span className="text-[12px] font-semibold text-[#8a8a9c] tabular-nums">{meta}</span>}
        <span className="w-11 text-right text-[14px] font-extrabold tabular-nums">{pct}%</span>
      </span>
      <span className="mt-2 block h-2 overflow-hidden rounded-full bg-[#EEF0F5]">
        <span className={cn('block h-full rounded-full', dot)} style={{ width: `${Math.max(2, pct)}%` }} />
      </span>
    </>
  )
  const cls = 'block rounded-xl px-3 py-2.5 transition-colors'
  return href ? (
    <Link href={href} className={cn(cls, 'hover:bg-[#F7F8FC]')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}
