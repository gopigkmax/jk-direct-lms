import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { CalendarCheck, Gauge as PhGauge, Medal as PhMedal, Repeat, Sparkle, Warning } from '@phosphor-icons/react/dist/ssr'
import { StickerIcon } from '@/components/sticker-icon'

import { cn } from '@/lib/utils'
import type { ClassSummary, Performer } from '@/modules/mentorship/domain/class-summary'
import type { PerformanceBand } from '@/modules/mentorship/domain/analysis'
import { BlockHead } from './home-blocks'

const BAND: Record<PerformanceBand, { label: string; chip: string; bar: string }> = {
  excellent: { label: 'Excellent', chip: 'bg-emerald-100 text-emerald-800', bar: 'bg-emerald-500' },
  'on-track': { label: 'On track', chip: 'bg-[#e8eefb] text-[#1d3f87]', bar: 'bg-[#2757b8]' },
  'needs-attention': { label: 'Needs attention', chip: 'bg-[#fff2d4] text-[#7a5a00]', bar: 'bg-[#e9a514]' },
  'falling-behind': { label: 'Falling behind', chip: 'bg-red-100 text-red-700', bar: 'bg-[#e0533d]' },
}
const ORDER: PerformanceBand[] = ['excellent', 'on-track', 'needs-attention', 'falling-behind']

const tile = 'rounded-[22px] bg-white p-3.5 shadow-[0_1px_3px_rgba(20,21,59,0.06)] ring-1 ring-[#ece6d6] sm:p-4'

function Ring({ value, total }: { value: number; total: number }) {
  const r = 30
  const c = 2 * Math.PI * r
  const frac = total ? value / total : 0
  return (
    <div className="relative size-[76px] shrink-0 sm:size-[84px]">
      <svg viewBox="0 0 72 72" className="size-full -rotate-90" aria-hidden>
        <circle cx="36" cy="36" r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="7" />
        <circle cx="36" cy="36" r={r} fill="none" stroke="#f2b705" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-extrabold">{Math.round(frac * 100)}%</span>
    </div>
  )
}

function Person({ p, rank, worst = false }: { p: Performer; rank?: number; worst?: boolean }) {
  const b = BAND[p.band]
  return (
    <li className="flex items-center gap-3 py-2">
      {rank !== undefined && <span className="w-4 shrink-0 text-center text-xs font-bold text-muted-foreground">{rank}</span>}
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold',
          worst ? 'bg-red-50 text-red-700' : rank === 1 ? 'bg-[#14153b] text-[#f2b705] ring-2 ring-[#f2b705] ring-offset-2' : 'bg-muted',
        )}
      >
        {p.name[0]?.toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold">{p.name}</span>
          <span className="shrink-0 text-sm font-extrabold">{p.score}</span>
        </span>
        <span className="mt-1.5 flex items-center gap-2">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <span className={cn('block h-full rounded-full', b.bar)} style={{ width: `${Math.max(4, p.score)}%` }} />
          </span>
          <span className={cn('shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold', b.chip)}>{b.label}</span>
        </span>
      </span>
    </li>
  )
}

/**
 * The director's Smart Topics on Home: how the class is doing today, who studies regularly, the
 * averages, a 14-day activity chart, and who is ahead and who is slipping.
 */
export function ClassSmartTopics({ title, href, s }: { title: string; href: string; s: ClassSummary }) {
  const peak = Math.max(1, s.started, ...s.activity)
  const banded = ORDER.reduce((n, b) => n + s.bands[b], 0)
  return (
    <section>
      <BlockHead title="Smart Topics" href={href} note={title} />

      {s.started === 0 ? (
        <Link href={href} className="flex items-center gap-4 rounded-[22px] bg-[#14153b] p-5 text-white">
          <StickerIcon icon={Sparkle} tone="gold" className="size-12" />
          <span className="min-w-0 flex-1">
            <span className="serif block text-xl font-semibold">No students have started yet</span>
            <span className="block text-xs text-white/65">Enrol students in Smart Topics to see the class here</span>
          </span>
          <ArrowRight className="size-5 shrink-0 text-[#f2b705]" aria-hidden />
        </Link>
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          {/* Today + the last 14 days */}
          <Link href={href} className="relative block overflow-hidden rounded-[22px] bg-[#14153b] p-4 text-white sm:p-5">
            <span className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-[#2757b8]/35 blur-2xl" aria-hidden />
            <div className="relative flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] font-bold tracking-[0.14em] text-[#f2b705] uppercase">Today</p>
                <p className="mt-1 text-[28px] leading-none font-extrabold sm:text-[32px]">
                  {s.doneToday}
                  <span className="text-lg font-semibold text-white/55"> / {s.started}</span>
                </p>
                <p className="mt-1 text-[13px] text-white/70">students finished their day</p>
              </div>
              <Ring value={s.doneToday} total={s.started} />
            </div>
            <div className="relative mt-4">
              <div className="flex h-14 items-end gap-[3px] sm:h-16" aria-label={`Students who finished, last ${s.activity.length} days`}>
                {s.activity.map((n, i) => {
                  const today = i === s.activity.length - 1
                  return (
                    <span key={i} className="flex h-full flex-1 items-end" title={`${n} ${today ? 'today' : `${s.activity.length - 1 - i} days ago`}`}>
                      <span className={cn('block w-full rounded-[4px]', today ? 'bg-[#f2b705]' : 'bg-white/25')} style={{ height: `${Math.max(6, (n / peak) * 100)}%` }} />
                    </span>
                  )
                })}
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] font-semibold text-white/45">
                <span>2 weeks ago</span>
                <span className="text-[#f2b705]">Today</span>
              </div>
            </div>
          </Link>

          {/* The four numbers */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            <div className={cn(tile, 'bg-[#e2f4ec] ring-[#cbe9dc]')}>
              <StickerIcon icon={Repeat} tone="green" className="size-9" />
              <p className="mt-2 text-[22px] leading-none font-extrabold text-[#0f5a40]">
                {s.regular}
                <span className="text-sm font-semibold text-[#0f5a40]/60">/{s.started}</span>
              </p>
              <p className="mt-0.5 text-[10.5px] font-bold text-[#0f5a40]">regular · 5+ of 7 days</p>
            </div>
            <div className={tile}>
              <StickerIcon icon={CalendarCheck} tone="blue" className="size-9" />
              <p className="mt-2 text-[22px] leading-none font-extrabold">{s.avgAttendance !== null ? `${s.avgAttendance}%` : '–'}</p>
              <p className="mt-0.5 text-[10.5px] font-bold text-muted-foreground">avg attendance</p>
            </div>
            <div className={tile}>
              <StickerIcon icon={PhGauge} tone="violet" className="size-9" />
              <p className="mt-2 text-[22px] leading-none font-extrabold">{s.avgScore ?? '–'}</p>
              <p className="mt-0.5 text-[10.5px] font-bold text-muted-foreground">avg performance</p>
            </div>
            <div className={cn(tile, s.needsAttention > 0 && 'bg-[#fdecea] ring-[#f6d3cd]')}>
              <StickerIcon icon={Warning} tone={s.needsAttention > 0 ? "red" : "ink"} className="size-9" />
              <p className={cn('mt-2 text-[22px] leading-none font-extrabold', s.needsAttention > 0 && 'text-[#c2412d]')}>{s.needsAttention}</p>
              <p className={cn('mt-0.5 text-[10.5px] font-bold', s.needsAttention > 0 ? 'text-[#9b2c1d]' : 'text-muted-foreground')}>need attention</p>
            </div>
          </div>

          {/* Who is ahead, who is slipping */}
          <div className="grid gap-2.5 sm:gap-3 md:grid-cols-2">
            <div className={tile}>
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 text-sm font-extrabold">
                  <StickerIcon icon={PhMedal} tone="gold" className="size-7" /> Top performers
                </p>
              </div>
              {banded > 0 && (
                <div className="mt-2.5 flex h-2 overflow-hidden rounded-full" aria-label="Class by performance band">
                  {ORDER.map((b) => (s.bands[b] ? <span key={b} className={BAND[b].bar} style={{ flex: s.bands[b] }} title={`${BAND[b].label}: ${s.bands[b]}`} /> : null))}
                </div>
              )}
              <ol className="mt-1 divide-y divide-[#f0ead9]">
                {s.top.map((p, i) => (
                  <Person key={p.name + i} p={p} rank={i + 1} />
                ))}
              </ol>
            </div>
            <div className={tile}>
              <p className="flex items-center gap-2 text-sm font-extrabold">
                <StickerIcon icon={Warning} tone="red" className="size-7" /> Needs attention
              </p>
              {s.slipping.length === 0 ? (
                <p className="mt-6 mb-4 text-center text-sm font-semibold text-[#16825d]">Everyone is keeping up</p>
              ) : (
                <ul className="mt-1 divide-y divide-[#f0ead9]">
                  {s.slipping.map((p, i) => (
                    <Person key={p.name + i} p={p} worst />
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[11px] text-muted-foreground">Missed 3+ of the last 7 days, or falling behind</p>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
