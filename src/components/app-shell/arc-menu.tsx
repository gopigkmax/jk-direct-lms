'use client'

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Receipt } from '@phosphor-icons/react/dist/ssr'
import { duo, type AppIcon } from '@/components/icons'
import { cn } from '@/lib/utils'
import { MetaBuilderMark } from '@/components/intel/metabuilder-mark'
import { useUnreadNotes } from '@/modules/intel/client/use-notes'
import { MODULES, activeModuleHref } from './modules'
import { arcSlots, isMain, slotAt, slotPoint, slotStep } from './arc-layout'

interface ArcItem {
  href: string
  label: string
  blurb: string
  icon: AppIcon
}

const OrdersIcon = duo(Receipt)

/**
 * Phones: Intelligence is not on the dial. It floats bottom-right instead, just above the MetaBuilder
 * chat launcher (pinned 16px off that corner), with the unread count on it.
 */
function IntelligenceButton({ hidden }: { hidden: boolean }) {
  const pathname = usePathname()
  const unread = useUnreadNotes(true)
  const here = pathname === '/intelligence' || pathname.startsWith('/intelligence/')
  return (
    <Link
      href="/intelligence"
      aria-label={unread > 0 ? `Intelligence, ${unread} unread` : 'Intelligence'}
      aria-current={here ? 'page' : undefined}
      className={cn(
        'fixed right-4 z-30 flex size-12 items-center justify-center rounded-full bg-white shadow-[0_10px_24px_-10px_rgba(20,21,59,0.55)] ring-1 ring-[#14153b]/10 transition-[transform,opacity] duration-200 active:scale-95',
        here && 'ring-2 ring-[#f2b705]',
        hidden && 'pointer-events-none scale-75 opacity-0',
      )}
      style={{ bottom: `calc(5.5rem + ${SAFE})` }}
    >
      <MetaBuilderMark size={22} />
      {unread > 0 && (
        <span className="absolute -top-1 -right-1 min-w-5 rounded-full bg-[#f2b705] px-1 text-center text-[10px] leading-5 font-bold text-[#14153b] ring-2 ring-white">{unread > 99 ? '99+' : unread}</span>
      )}
    </Link>
  )
}

/** The hub (the middle panel with the name) ends this far inside the arc, leaving room for the item names. */
const HUB_GAP = 64
/** Icon sizes: the three main places (Home, Smart Topics, Tasks) are larger. */
const MAIN_ICON = 56
const ICON = 44

/**
 * The phone menu: a gold half-circle at the bottom centre. Tap it and a half-circle dial opens with
 * every module on its arc — Home at the top centre, Smart Topics and Tasks either side, drawn larger; the one you point at lights up and its name shows in the hub. Tap an
 * item, or press the half-circle, slide your thumb toward an item and let go — one gesture.
 * Shown below `lg`; the sidebar takes over from there. Intelligence floats bottom-right instead of
 * sitting on the dial.
 */
export function ArcMenu({ allowed, isSuperAdmin, canSeeIntelligence }: { allowed: string[]; isSuperAdmin: boolean; canSeeIntelligence: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pointed, setPointed] = useState<number | null>(null)
  const [width, setWidth] = useState(375)
  /** The gesture in progress: started on the gold button (press-and-slide) or on the open dial. */
  const gesture = useRef({ active: false, fromTrigger: false, x: 0, y: 0, moved: false })
  const inset = useRef(0)

  // Close on route change (adjust state during render, no effect).
  const [seen, setSeen] = useState(pathname)
  if (seen !== pathname) {
    setSeen(pathname)
    setOpen(false)
    setPointed(null)
  }

  // Settings isn't on the dial: on phones it's in the account panel (top right).
  const items: ArcItem[] = [
    ...MODULES.filter((m) => allowed.includes(m.href) && m.href !== '/settings').map((m) => (m.href === '/purchases' && isSuperAdmin ? { ...m, href: '/purchases/admin', label: 'Orders', blurb: 'Orders received', icon: OrdersIcon } : m)),
  ]
  // Home in the centre, Smart Topics left of it, Tasks right of it, the rest outward (./arc-layout.ts).
  const slots = arcSlots(items.map((i) => i.href))
  const slotList = items.map((i) => slots.get(i.href) ?? 0)
  const step = slotStep(slotList)
  const activeHref = activeModuleHref(pathname)
  const current = items.find((i) => i.href === activeHref || (i.href === '/purchases/admin' && activeHref === '/purchases') || pathname.startsWith(i.href + '/') || pathname === i.href)

  // The dial's size follows the screen: the arc nearly fills the width, capped on tablets.
  const radius = Math.max(112, Math.min(width / 2 - 38, 168))
  const disc = radius + 46

  const hubPoint = () => ({ x: window.innerWidth / 2, y: window.innerHeight - inset.current })
  /** The item under a finger at (x, y), or null on the hub (a dead zone) / off the dial. */
  const pointAt = (x: number, y: number) => {
    const hub = hubPoint()
    const slot = slotAt(x - hub.x, hub.y - y, slotList, step, radius - HUB_GAP, radius + 90)
    if (slot === null) return null
    const i = slotList.indexOf(slot)
    return i < 0 ? null : i
  }

  const show = () => {
    setWidth(window.innerWidth)
    inset.current = safeAreaBottom()
    setOpen(true)
  }
  const close = useCallback(() => {
    setOpen(false)
    setPointed(null)
    gesture.current.active = false
  }, [])
  const begin = (e: React.PointerEvent, fromTrigger: boolean) => {
    gesture.current = { active: true, fromTrigger, x: e.clientX, y: e.clientY, moved: false }
  }
  const go = (i: number) => {
    const target = items[i]
    close()
    if (target && target.href !== pathname) router.push(target.href)
  }

  const track = (e: React.PointerEvent) => {
    const g = gesture.current
    if (!g.active) return
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) g.moved = true
    const next = pointAt(e.clientX, e.clientY)
    if (next !== pointed) {
      if (next !== null) navigator.vibrate?.(6)
      setPointed(next)
    }
  }

  // Escape closes; the page under the dial doesn't scroll while it is open.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, close])

  const shown = pointed !== null ? items[pointed] : null

  return (
    <div className="lg:hidden print:hidden">
      {canSeeIntelligence && <IntelligenceButton hidden={open} />}
      {/* The dial */}
      <div
        className={cn('fixed inset-0 z-40 touch-none', open ? 'visible' : 'pointer-events-none invisible')}
        aria-hidden={!open}
        onPointerDown={(e) => {
          begin(e, false)
          track(e)
        }}
        onPointerMove={track}
        onPointerUp={(e) => {
          const g = gesture.current
          if (!g.active) return
          g.active = false
          const at = pointAt(e.clientX, e.clientY)
          // Slid from the gold button onto an item, or tapped an item on the open dial: go there.
          if (at !== null && (g.moved || !g.fromTrigger)) go(at)
          // A plain tap on the gold button just opens the dial; so does sliding back to the hub.
          else if (g.fromTrigger || g.moved) setPointed(null)
          // A tap on the backdrop or the hub closes it.
          else close()
        }}
        // A phone sends the tap's mouse events and click AFTER pointer up, hit-tested afresh. By then
        // the dial has closed, so that "ghost" click landed on the page underneath (a card, a link) and
        // overrode the navigation just started — the next item needed a second tap. Taps here are fully
        // handled on pointer up, so cancel the synthetic click.
        onTouchEnd={(e) => e.preventDefault()}
      >
        <div className={cn('absolute inset-0 bg-[#0b0c24]/55 backdrop-blur-[3px] transition-opacity duration-300', open ? 'opacity-100' : 'opacity-0')} />

        <nav
          aria-label="Main"
          className={cn(
            'absolute bottom-0 left-1/2 origin-bottom overflow-visible rounded-t-full transition-[transform,opacity] duration-300 ease-[cubic-bezier(.2,.9,.3,1.15)]',
            'bg-[#14153b] bg-[radial-gradient(70%_90%_at_50%_100%,rgba(39,87,184,0.45),transparent_70%)] shadow-[0_-18px_50px_-20px_rgba(0,0,0,0.6)] ring-1 ring-white/10',
            open ? 'opacity-100' : 'opacity-0',
          )}
          style={{ width: disc * 2, height: `calc(${disc}px + ${SAFE})`, transform: `translateX(-50%) scale(${open ? 1 : 0.5})` }}
        >
          {/* faint guide arc */}
          <span aria-hidden className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-t-full border border-b-0 border-dashed border-white/10" style={{ width: radius * 2, height: radius, bottom: SAFE }} />

          {items.map((it, i) => {
            const slot = slotList[i]
            const { x, y } = slotPoint(slot, step, radius)
            const main = isMain(it.href)
            const size = main ? MAIN_ICON : ICON
            // The name sits just inside its icon, toward the hub: neighbours are along the arc, so it never covers one.
            const inward = slotPoint(slot, step, radius - size / 2 - 16)
            // As wide as the gap to the next name allows (a long name wraps to two short lines instead).
            const labelWidth = Math.min(68, 2 * (radius - size / 2 - 16) * Math.sin(((step / 2) * Math.PI) / 180) - 4)
            const isCurrent = it === current
            const isPointed = pointed === i
            const Icon = it.icon
            const pop = {
              transform: `translate(-50%, 50%) scale(${open ? 1 : 0.3})`,
              opacity: open ? 1 : 0,
              transition: 'transform .35s cubic-bezier(.2,.9,.3,1.3), opacity .25s',
              transitionDelay: open ? `${60 + Math.abs(slot) * 45}ms` : '0ms',
            }
            return (
              <Fragment key={it.href}>
                <Link
                  href={it.href}
                  tabIndex={open ? 0 : -1}
                  aria-label={it.label}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={(e) => {
                    // Pointer taps are handled by the dial (pointer up); this is for the keyboard.
                    if (e.detail > 0) e.preventDefault()
                    else close()
                  }}
                  onFocus={() => setPointed(i)}
                  className={cn(
                    'absolute flex items-center justify-center rounded-full outline-none transition-[background-color,box-shadow] duration-150',
                    isPointed
                      ? 'bg-[#f2b705] text-[#14153b] shadow-[0_0_0_6px_rgba(242,183,5,0.22),0_10px_24px_-8px_rgba(242,183,5,0.7)]'
                      : isCurrent
                        ? 'bg-white text-[#14153b] ring-2 ring-[#f2b705]'
                        : main
                          ? 'bg-white/[0.14] text-white ring-1 ring-[#f2b705]/45'
                          : 'bg-white/[0.08] text-white/85 ring-1 ring-white/15',
                  )}
                  style={{ ...pop, width: size, height: size, left: `calc(50% + ${x}px)`, bottom: `calc(${y}px + ${SAFE})` }}
                >
                  <Icon className={main ? 'size-[26px]' : 'size-5'} weight={isPointed || isCurrent ? 'fill' : 'duotone'} />
                </Link>
                <span
                  aria-hidden
                  className={cn(
                    'pointer-events-none absolute text-center leading-[1.1] transition-colors',
                    // Main names may wrap by word (Smart / Topics); the others stay on one tight line.
                    main ? 'line-clamp-2 text-[11px] font-bold' : 'truncate text-[10px] font-semibold tracking-tight whitespace-nowrap',
                    isPointed ? 'text-[#f2b705]' : main ? 'text-white' : 'text-white/65',
                  )}
                  style={{ ...pop, width: labelWidth, left: `calc(50% + ${inward.x}px)`, bottom: `calc(${inward.y}px + ${SAFE})` }}
                >
                  {it.label}
                </span>
              </Fragment>
            )
          })}

          {/* The hub: what you're pointing at (or where you are) */}
          <div
            className="pointer-events-none absolute left-1/2 flex -translate-x-1/2 flex-col items-center justify-end rounded-t-full bg-white/[0.06] px-3 pb-3 text-center ring-1 ring-white/10"
            style={{ width: (radius - HUB_GAP) * 2, height: radius - HUB_GAP, bottom: SAFE }}
          >
            <span className="text-[10px] font-bold tracking-[0.18em] text-white/45 uppercase">{shown ? 'Open' : 'You are in'}</span>
            <span className="display mt-0.5 max-w-full truncate text-lg leading-tight font-extrabold text-white">{(shown ?? current)?.label ?? 'Menu'}</span>
            <span className="mt-0.5 line-clamp-1 max-w-full text-[11px] text-white/55">{(shown ?? current)?.blurb ?? 'Point at a place to go'}</span>
          </div>
        </nav>
      </div>

      {/* The half-circle that opens it. Press and slide to pick in one go. */}
      <button
        type="button"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        onPointerDown={(e) => {
          if (open) return
          e.preventDefault()
          // Let the slide continue on the dial (touch would otherwise stay captured by this button).
          ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
          begin(e, true)
          show()
        }}
        // Touch events stay with the element the finger went down on: a press-and-slide from here onto
        // an item ends on this button, so its ghost click must be cancelled here too (see the dial).
        onTouchEnd={(e) => e.preventDefault()}
        onClick={(e) => {
          // Keyboard (Enter / Space) opens or closes; pointers are handled above and on the dial.
          if (e.detail !== 0) return
          if (open) close()
          else show()
        }}
        className={cn(
          'fixed bottom-0 left-1/2 z-50 flex -translate-x-1/2 touch-none flex-col items-center justify-start rounded-t-full pt-2.5 transition-[transform,opacity] duration-200 select-none',
          'bg-linear-to-b from-[#ffd75a] via-[#f2b705] to-[#d99a00] text-[#14153b] shadow-[0_-6px_22px_-6px_rgba(20,21,59,0.55)] ring-4 ring-[#14153b]/90',
          open ? 'pointer-events-none translate-y-full opacity-0' : 'active:scale-95',
        )}
        style={{ width: 92, height: `calc(46px + ${SAFE})`, paddingBottom: SAFE }}
      >
        {current ? <current.icon className="size-[22px]" weight="fill" /> : <span className="size-[22px]" />}
        <span className="mt-0.5 h-1 w-7 rounded-full bg-[#14153b]/25" aria-hidden />
      </button>
    </div>
  )
}

/** The home-indicator gap on iPhones (installed app). */
const SAFE = 'env(safe-area-inset-bottom, 0px)'

/** The same gap in pixels, for the pointer maths. */
function safeAreaBottom(): number {
  const probe = document.createElement('div')
  probe.style.cssText = `position:fixed;bottom:0;height:${SAFE};visibility:hidden`
  document.body.appendChild(probe)
  const h = probe.getBoundingClientRect().height
  probe.remove()
  return h
}
