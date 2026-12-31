'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { PC, card, tint } from '@/components/porcelain/ui'
import { cn } from '@/lib/utils'
import { Messy } from './messy'

export interface MessyUpdate {
  /** The short heading chalked at the top of the board. */
  tag: string
  /** The one thing to read: a number or a few words. */
  big: string
  line: string
  href: string
  label: string
  /** Good news: confetti flies when this board comes up. */
  party?: boolean
}

const TURN_MS = 6000
/** Where each confetti piece flies to, and its colour. */
const CONFETTI = [
  ['-70px', '-38px', '#ffd97a'],
  ['64px', '-42px', '#bbd0fd'],
  ['-86px', '8px', '#f0507b'],
  ['84px', '2px', '#f2b705'],
  ['-44px', '36px', '#0f766e'],
  ['48px', '34px', '#ffd97a'],
] as const

/**
 * Messy holds up today's board: one update at a time, turning by itself or with the arrows either side.
 * The board swings in from the side it came from and Messy hops. It stops turning while the pointer or
 * keyboard is on it.
 */
export function MessyCard({ updates }: { updates: MessyUpdate[] }) {
  // `way` is the side the next board swings in from: 1 forwards, -1 back.
  const [{ at, way }, setTurn] = useState({ at: 0, way: 1 })
  const [held, setHeld] = useState(false)
  const count = updates.length

  useEffect(() => {
    if (held || count < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(() => setTurn((s) => ({ at: (s.at + 1) % count, way: 1 })), TURN_MS)
    return () => clearTimeout(t)
  }, [at, held, count])

  const now = count ? at % count : 0
  const u = updates[now]
  if (!u) return null
  const go = (step: 1 | -1) => setTurn({ at: (now + step + count) % count, way: step })

  const arrow = (step: 1 | -1, label: string, Icon: React.ElementType) => (
    <button type="button" aria-label={label} onClick={() => go(step)} className="flex size-10 shrink-0 items-center justify-center rounded-full transition active:scale-90 max-sm:size-9" style={{ background: tint(PC.em, 14), color: PC.em }}>
      <Icon className="size-5" strokeWidth={3} aria-hidden />
    </button>
  )

  return (
    <section
      aria-label="Messy’s daily updates"
      className={cn(card, 'flex min-h-0 flex-col overflow-hidden p-3 max-sm:p-2')}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {/* The chalkboard, in a wooden frame. */}
      <div key={now} className="messy-board relative flex min-h-28 flex-1 flex-col max-sm:min-h-24" style={{ '--way': way } as React.CSSProperties}>
        <Link href={u.href} className="flex flex-1 flex-col items-center justify-center rounded-2xl border-4 border-[var(--pc-tan)] bg-[var(--pc-deep)] px-3 pt-4 pb-2 text-center text-white">
          <span className="text-[11px] font-bold text-white/70">{u.tag}</span>
          <span className="mt-0.5 line-clamp-1 max-w-full text-2xl leading-tight font-extrabold [overflow-wrap:anywhere]">{u.big}</span>
          <span className="line-clamp-1 text-[12.5px] font-semibold text-white/85">{u.line}</span>
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11.5px] font-bold">
            {u.label} <ArrowRight className="messy-nudge size-3" aria-hidden />
          </span>
        </Link>
        {u.party && (
          <span className="pointer-events-none absolute top-1/2 left-1/2" aria-hidden>
            {CONFETTI.map(([x, y, colour]) => (
              <i key={x + y} className="messy-confetti absolute block size-2 rounded-[2px]" style={{ background: colour, '--x': x, '--y': y } as React.CSSProperties} />
            ))}
          </span>
        )}
        {/* Which board this is: the bar of the current one fills until it turns. */}
        {count > 1 && (
          <span className="absolute inset-x-4 top-1.5 flex gap-1">
            {updates.map((x, i) => (
              <button key={x.tag} type="button" aria-label={x.tag} aria-current={i === now} onClick={() => setTurn({ at: i, way: i < now ? -1 : 1 })} className="relative flex h-3 after:absolute after:inset-x-0 after:-inset-y-2.5 flex-1 items-center">
                <span className="tour-bar block h-1 w-full overflow-hidden rounded-full bg-white/25" style={{ '--tour-ms': `${TURN_MS}ms` } as React.CSSProperties}>
                  {i === now ? <span key={String(held)} className="block h-full origin-left bg-[var(--pc-tan)]" style={held ? { animation: 'none' } : undefined} /> : i < now && <span className="block h-full bg-white/70" style={{ animation: 'none' }} />}
                </span>
              </button>
            ))}
          </span>
        )}
      </div>

      {/* Messy under it, his hands on the frame, an arrow either side. */}
      <div className="-mt-2 flex items-end justify-between gap-2">
        {count > 1 ? arrow(-1, 'Previous update', ChevronLeft) : <span className="size-10" />}
        <div key={now} className="messy-hop relative z-10">
          <Messy pose="hold" className="h-24 w-auto overflow-visible max-sm:h-14" />
        </div>
        {count > 1 ? arrow(1, 'Next update', ChevronRight) : <span className="size-10" />}
      </div>
    </section>
  )
}
