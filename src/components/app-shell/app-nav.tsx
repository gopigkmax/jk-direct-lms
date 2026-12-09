'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { GearSix, Receipt } from '@phosphor-icons/react/dist/ssr'
import { duo, type AppIcon } from '@/components/icons'
import { cn } from '@/lib/utils'
import { MetaBuilderMark } from '@/components/intel/metabuilder-mark'
import { useUnreadNotes } from '@/modules/intel/client/use-notes'
import { AccountPanel } from './account-panel'
import { NotificationsBell } from './notifications-bell'
import { MithraAvatar } from '@/components/companion/mithra-avatar'
import { toggleMithra } from '@/components/companion/companion'
import { MODULES, activeModuleHref, splitForDock } from './modules'

/**
 * The app's menu in liquid glass on a night sky (deep navy with a gold and a blue light). Every
 * screen size gets the glass top bar (TopBar); from `lg` it carries the modules as tabs, below `lg`
 * they are on the floating dock at the bottom (Dock), whose middle is the logo.
 *
 * Its look lives in globals.css (.nav-night, .lglass, .nav-tab, .glass-btn, .dock-item), not in
 * Tailwind colour classes: the menu is the same in light and dark mode, and the generated dark theme
 * re-colours every Tailwind colour class. The bar's height is `--bar-h`.
 */

export interface NavProps {
  /** Module hrefs this person may see (decided on the server). */
  allowed: string[]
  isSuperAdmin: boolean
  canSeeIntelligence: boolean
}

interface MenuItem {
  href: string
  label: string
  /** The dock's label, where the full name doesn't fit. */
  short: string
  icon: AppIcon
  active: boolean
  badge?: number
}

const OrdersIcon = duo(Receipt)
const SettingsIcon = duo(GearSix)
function IntelIcon({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center justify-center', className)}>
      <MetaBuilderMark size={17} />
    </span>
  )
}

const SHORT: Record<string, string> = { '/smart-topics': 'Topics' }

/** The menu this person sees, with the selected entry marked. */
function useMenu({ allowed, isSuperAdmin, canSeeIntelligence }: NavProps): MenuItem[] {
  const pathname = usePathname()
  const unread = useUnreadNotes(canSeeIntelligence)
  const here = activeModuleHref(pathname)
  const items: MenuItem[] = MODULES.filter((m) => allowed.includes(m.href)).map((m) => {
    // The shop is "Purchases" for students; the director (super admin) gets "Orders" in its place — the
    // orders received, at /purchases/admin.
    const orders = m.href === '/purchases' && isSuperAdmin
    const label = orders ? 'Orders' : m.label
    return { href: orders ? '/purchases/admin' : m.href, label, short: SHORT[m.href] ?? label, icon: orders ? OrdersIcon : m.icon, active: here === m.href }
  })
  if (canSeeIntelligence) {
    const on = pathname === '/intelligence' || pathname.startsWith('/intelligence/')
    items.push({ href: '/intelligence', label: 'Intelligence', short: 'Intel', icon: IntelIcon, active: on, badge: unread })
  }
  return items
}

/** A gold count. Inline colours: it is the same in dark mode. */
function Badge({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('rounded-full px-1.5 text-[10px] leading-[18px] font-extrabold', className)} style={{ background: '#f2b705', color: '#14153b' }}>
      {n > 99 ? '99+' : n}
    </span>
  )
}

/** The logo (as it is, no ring) and the wordmark — bold capitals, "RE" in gold. Don't restyle the wordmark. */
function Brand() {
  return (
    <Link href="/dashboard" className="flex min-w-0 shrink-0 items-center gap-3" aria-label="JK Direct home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.png" alt="" width={48} height={48} className="size-10 rounded-full shadow-[0_8px_18px_-6px_rgba(0,0,0,0.7)] lg:size-12" />
      <span className="text-[17px] font-extrabold tracking-tight lg:text-[19px]" style={{ color: '#fff' }}>
        JK DI<span style={{ color: '#f2b705' }}>RE</span>CT
      </span>
    </Link>
  )
}

/**
 * The tabs (lg+) with the liquid lens: one drop of blue glass that rests on the open tab and flows
 * to whichever tab the cursor (or keyboard focus) is on, then back when it leaves. The lens is placed
 * by its left and right edges; the edge on the side it is heading moves faster, so it stretches as it
 * travels and catches up with a little overshoot (.nav-lens in globals.css).
 */
function LiquidTabs({ tabs }: { tabs: MenuItem[] }) {
  const navRef = useRef<HTMLElement>(null)
  const [target, setTarget] = useState<string | null>(null)
  const [box, setBox] = useState<{ l: number; r: number; tl: string; tr: string } | null>(null)
  const activeHref = tabs.find((t) => t.active)?.href ?? null
  const at = target ?? activeHref

  const place = useCallback(() => {
    const nav = navRef.current
    const el = at ? nav?.querySelector<HTMLElement>(`[data-href="${CSS.escape(at)}"]`) : null
    if (!nav || !el) return setBox(null)
    const l = el.offsetLeft
    const r = nav.clientWidth - (el.offsetLeft + el.offsetWidth)
    setBox((prev) => {
      // First showing: appear in place, no flow from the corner.
      if (!prev) return { l, r, tl: '0s', tr: '0s' }
      if (prev.l === l && prev.r === r) return prev
      // Heading right: the right edge leads. Heading left: the left edge leads.
      const right = l > prev.l
      return { l, r, tl: right ? '0.52s' : '0.3s', tr: right ? '0.3s' : '0.52s' }
    })
  }, [at])

  useLayoutEffect(() => {
    place()
  }, [place])
  useEffect(() => {
    // Fonts loading or the window resizing move the tabs: follow them.
    window.addEventListener('resize', place)
    void document.fonts?.ready.then(place)
    return () => window.removeEventListener('resize', place)
  }, [place])

  return (
    <nav ref={navRef} aria-label="Main" onPointerLeave={() => setTarget(null)} onBlur={() => setTarget(null)} className="relative hidden items-center gap-1 p-1 lg:flex xl:gap-1.5">
      <span
        aria-hidden
        className="nav-lens"
        data-on={box ? '' : undefined}
        style={box ? ({ '--l': `${box.l}px`, '--r': `${box.r}px`, '--tl': box.tl, '--tr': box.tr } as React.CSSProperties) : undefined}
      />
      {tabs.map((t) => {
        const Icon = t.icon
        return (
          <Link
            key={t.href}
            href={t.href}
            data-href={t.href}
            data-lens={at === t.href ? '' : undefined}
            aria-current={t.active ? 'page' : undefined}
            onPointerEnter={() => setTarget(t.href)}
            onFocus={() => setTarget(t.href)}
            className="nav-tab"
          >
            <Icon className="nav-ico" />
            {t.label}
            {!!t.badge && <Badge n={t.badge} />}
          </Link>
        )
      })}
    </nav>
  )
}

/** The glass top bar, on every page and every screen size. */
export function TopBar({ name, email, canOpenSettings, canUseCompanion, ...nav }: NavProps & { name: string; email: string; canOpenSettings: boolean; canUseCompanion: boolean }) {
  // Settings has its own button beside the bell, so it isn't a tab.
  const tabs = useMenu(nav).filter((i) => i.href !== '/settings')
  const settingsActive = activeModuleHref(usePathname()) === '/settings'
  return (
    <header className="nav-night font-nav sticky top-[var(--view-as-h,0px)] z-30 h-[var(--bar-h)] px-2 py-2 sm:px-3 lg:px-4 lg:py-3">
      <div
        // The glass's light follows the cursor (--mx/--my, eased in globals.css) and drifts back when it leaves.
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
          e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
        }}
        onPointerLeave={(e) => {
          e.currentTarget.style.removeProperty('--mx')
          e.currentTarget.style.removeProperty('--my')
        }}
        className="lglass flex h-full items-center gap-3 rounded-[22px] px-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-6 lg:rounded-[26px] lg:px-4">
        <Brand />
        <LiquidTabs tabs={tabs} />
        <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0 lg:justify-self-end lg:gap-2.5">
          {canOpenSettings && (
            <Link href="/settings" aria-label="Settings" aria-current={settingsActive ? 'page' : undefined} className="lglass glass-btn hidden lg:flex">
              <SettingsIcon className="size-5" />
            </Link>
          )}
          {/* Phones open Mithra here; computers have its round button in the corner. */}
          {canUseCompanion && (
            <button type="button" onClick={toggleMithra} aria-label="Chat with Mithra" className="lglass glass-btn overflow-hidden lg:hidden">
              <MithraAvatar size={40} />
            </button>
          )}
          <NotificationsBell />
          <AccountPanel name={name} email={email} canOpenSettings={canOpenSettings} />
        </div>
      </div>
    </header>
  )
}

/**
 * Phones and tablets (< lg): a floating liquid-glass dock at the bottom with the main places, and the
 * logo raised in its middle. The logo fans out the rest (Purchases, Settings…) as glass pills.
 */
export function Dock(nav: NavProps) {
  const pathname = usePathname()
  const items = useMenu(nav)
  const { dock, fan } = splitForDock(items.map((i) => i.href))
  const pick = (hrefs: string[]) => hrefs.map((h) => items.find((i) => i.href === h)!)
  const onDock = pick(dock)
  const inFan = pick(fan)
  const left = onDock.slice(0, Math.ceil(onDock.length / 2))
  const right = onDock.slice(left.length)
  const fanActive = inFan.some((i) => i.active)
  const [open, setOpen] = useState(false)

  // Close on route change (adjust state during render, no effect).
  const [at, setAt] = useState(pathname)
  if (at !== pathname) {
    setAt(pathname)
    setOpen(false)
  }
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const dockItem = (item: MenuItem) => {
    const Icon = item.icon
    return (
      <Link key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined} className="dock-item relative active:scale-95">
        <span className="dock-pill">
          <Icon className="size-5" />
        </span>
        {item.short}
        {!!item.badge && <Badge n={item.badge} className="absolute -top-1 right-0.5" />}
      </Link>
    )
  }
  const logo = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/logo.png" alt="" width={64} height={64} className="size-full rounded-full" />
  )
  const logoClass = 'absolute -top-6 left-1/2 size-16 -translate-x-1/2 rounded-full transition-[transform,box-shadow] duration-200 active:scale-95'
  const logoGlow = { boxShadow: open || fanActive ? '0 0 0 3px #f2b705, 0 0 30px rgba(242,183,5,0.6)' : '0 0 28px rgba(242,183,5,0.45), 0 12px 24px -8px rgba(0,0,0,0.7)' }

  return (
    <div className="font-nav lg:hidden print:hidden">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close menu"
        onClick={() => setOpen(false)}
        className={cn('fixed inset-0 z-40 backdrop-blur-[3px] transition-opacity duration-200', open ? 'opacity-100' : 'pointer-events-none opacity-0')}
        style={{ background: 'rgba(11,12,36,0.45)' }}
      />

      {inFan.length > 0 && (
        <div
          id="dock-fan"
          className={cn(
            'fixed inset-x-0 z-40 flex flex-wrap justify-center gap-2.5 px-6 transition-[transform,opacity] duration-200 ease-out',
            open ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0',
          )}
          style={{ bottom: 'calc(7.25rem + env(safe-area-inset-bottom))' }}
        >
          {inFan.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                tabIndex={open ? 0 : -1}
                aria-current={item.active ? 'page' : undefined}
                className="lglass lglass-night dock-item flex h-12 w-auto flex-row gap-2 rounded-full py-0 pr-4 pl-1.5 text-[14px]"
              >
                <span className="dock-pill w-9">
                  <Icon className="size-[18px]" />
                </span>
                {item.label}
                {!!item.badge && <Badge n={item.badge} />}
              </Link>
            )
          })}
        </div>
      )}

      <nav aria-label="Main" className="fixed inset-x-3 z-40 mx-auto max-w-md" style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
        <div className="lglass lglass-night flex h-[72px] items-center justify-around rounded-[28px] px-1">
          {left.map(dockItem)}
          <span className="w-16 shrink-0" aria-hidden />
          {right.map(dockItem)}
          {inFan.length > 0 ? (
            <button type="button" aria-label={open ? 'Close menu' : 'More'} aria-expanded={open} aria-controls="dock-fan" onClick={() => setOpen((o) => !o)} className={logoClass} style={logoGlow}>
              {logo}
            </button>
          ) : (
            <Link href="/dashboard" aria-label="JK Direct home" className={logoClass} style={logoGlow}>
              {logo}
            </Link>
          )}
        </div>
      </nav>
    </div>
  )
}
