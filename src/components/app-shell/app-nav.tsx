'use client'

import { useEffect, useState, type MouseEvent } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Sym } from '@/components/porcelain/ui'
import type { AppIcon } from '@/components/icons'
import { cn } from '@/lib/utils'
import { MetaBuilderMark } from '@/components/intel/metabuilder-mark'
import { useUnreadNotes } from '@/modules/intel/client/use-notes'
import { AccountPanel } from './account-panel'
import { NotificationsBell } from './notifications-bell'
import { MODULES, activeModuleHref, splitForDock } from './modules'
import { useSlidingPill, type PillBox } from './use-sliding-pill'

/**
 * The app's menu. Every screen size gets the top bar (TopBar); from `lg` it carries the modules as
 * tabs, below `lg` they are on the floating dock at the bottom (Dock), whose middle is the logo.
 * Its look lives in globals.css (.nav-bar, .nav-tab, .glass-btn, .dock-item). The bar's height is `--bar-h`.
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

/** The menu's own glyph for each place (Material Symbols Rounded). */
const GLYPH: Record<string, string> = { '/dashboard': 'grid_view', '/smart-topics': 'menu_book', '/advanced-topics': 'quiz', '/tasks': 'task_alt', '/subjects': 'school', '/purchases': 'shopping_bag', '/progress': 'monitoring', '/settings': 'settings' }
const glyph = (name: string): AppIcon =>
  function Glyph({ className }) {
    return <Sym name={name} className={className} />
  }
const ICONS: Record<string, AppIcon> = Object.fromEntries(Object.entries(GLYPH).map(([href, name]) => [href, glyph(name)]))
function IntelIcon({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center justify-center', className)}>
      <MetaBuilderMark size={17} />
    </span>
  )
}

const SHORT: Record<string, string> = { '/smart-topics': 'Topics', '/advanced-topics': 'Advanced' }

/**
 * The address the menu highlights: where you just tapped, before the new page has arrived, so the
 * highlight moves at once. `go` goes on each menu link.
 */
function useTappedPath() {
  const pathname = usePathname()
  const [tapped, setTapped] = useState<string | null>(null)
  const [at, setAt] = useState(pathname)
  if (at !== pathname) {
    setAt(pathname)
    setTapped(null)
  }
  const go = (href: string) => (e: MouseEvent) => {
    // A new tab or window leaves this page where it is.
    if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) setTapped(href)
  }
  return { path: tapped ?? pathname, go }
}

/** The menu this person sees, with the selected entry marked. */
function useMenu({ allowed, isSuperAdmin, canSeeIntelligence }: NavProps, pathname: string): MenuItem[] {
  const unread = useUnreadNotes(canSeeIntelligence)
  const here = activeModuleHref(pathname)
  const items: MenuItem[] = MODULES.filter((m) => allowed.includes(m.href)).map((m) => {
    // The shop is "Purchases" for students; the director (super admin) gets "Orders" in its place — the
    // orders received, at /purchases/admin.
    const orders = m.href === '/purchases' && isSuperAdmin
    const label = orders ? 'Orders' : m.label
    return { href: orders ? '/purchases/admin' : m.href, label, short: SHORT[m.href] ?? label, icon: orders ? ICONS['/purchases'] : (ICONS[m.href] ?? m.icon), active: here === m.href }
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

/** The highlight that slides to the selected entry. */
function Pill({ box, className }: { box: PillBox | null; className: string }) {
  if (!box) return null
  return <span aria-hidden className={cn('nav-pill', className)} style={{ width: box.width, height: box.height, transform: `translate3d(${box.x}px, ${box.y}px, 0)` }} />
}

/** The logo (as it is, no ring) and the wordmark — bold capitals, "RE" in gold. Don't restyle the wordmark. */
function Brand() {
  return (
    <Link href="/dashboard" className="flex min-w-0 shrink-0 items-center gap-3" aria-label="JK Direct home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.png" alt="" width={48} height={48} className="size-10 lg:size-12" />
      {/* Satoshi 900, the opening screen's face: the app face stops at a lighter 800. */}
      <span className="text-[18px] tracking-tight whitespace-nowrap antialiased lg:text-[21px]" style={{ color: 'var(--jk-ink)', fontFamily: 'var(--font-sans)', fontWeight: 900 }}>
        JK DI<span style={{ color: '#f2b705' }}>RE</span>CT
      </span>
    </Link>
  )
}

/** The tabs (lg+): a white pill; the open one is dark. */
function Tabs({ tabs, go }: { tabs: MenuItem[]; go: ReturnType<typeof useTappedPath>['go'] }) {
  const [ref, box] = useSlidingPill<HTMLElement>(tabs.find((t) => t.active)?.href ?? '', "[aria-current='page']")
  return (
    <nav ref={ref} aria-label="Main" data-slider={box ? '' : undefined} className="nav-tabs relative hidden items-center gap-1 p-1.5 lg:flex">
      <Pill box={box} className="nav-pill-tab" />
      {tabs.map((t) => {
        const Icon = t.icon
        return (
          <Link key={t.href} href={t.href} onClick={go(t.href)} aria-current={t.active ? 'page' : undefined} className="nav-tab">
            <Icon className="nav-ico" />
            {t.label}
            {!!t.badge && <Badge n={t.badge} />}
          </Link>
        )
      })}
    </nav>
  )
}

/** The top bar, on every page and every screen size. */
export function TopBar({ name, email, ...nav }: NavProps & { name: string; email: string }) {
  // Settings has its own button beside the bell, so it isn't a tab.
  const { path, go } = useTappedPath()
  const tabs = useMenu(nav, path).filter((i) => i.href !== '/settings')
  const settingsActive = activeModuleHref(path) === '/settings'
  return (
    <header className="nav-bar sticky top-[var(--view-as-h,0px)] z-30 flex h-[var(--bar-h)] items-center gap-3 px-4 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-6 lg:px-8 2xl:px-12">
      <Brand />
      <Tabs tabs={tabs} go={go} />
      <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0 lg:justify-self-end lg:gap-2.5">
        <Link href="/settings" onClick={go('/settings')} aria-label="Settings" title="Settings" aria-current={settingsActive ? 'page' : undefined} className="glass-btn glass-btn-gear hidden lg:flex">
          <Sym name="settings" />
        </Link>
        <NotificationsBell who={`${email} ${nav.allowed.join()}`} />
        <AccountPanel name={name} email={email} />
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
  const { path, go } = useTappedPath()
  const items = useMenu(nav, path)
  const { dock, fan } = splitForDock(items.map((i) => i.href))
  const pick = (hrefs: string[]) => hrefs.map((h) => items.find((i) => i.href === h)!)
  const onDock = pick(dock)
  const inFan = pick(fan)
  const left = onDock.slice(0, Math.ceil(onDock.length / 2))
  const right = onDock.slice(left.length)
  const fanActive = inFan.some((i) => i.active)
  const [open, setOpen] = useState(false)
  const [dockRef, dockBox] = useSlidingPill<HTMLDivElement>(onDock.find((i) => i.active)?.href ?? '', "[aria-current='page'] .dock-pill")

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
      <Link key={item.href} href={item.href} onClick={go(item.href)} aria-current={item.active ? 'page' : undefined} className="dock-item relative z-10 active:scale-95">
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
  const logoGlow = { boxShadow: open || fanActive ? '0 0 0 3px #f2b705' : '0 10px 22px -10px rgba(31,34,48,0.55)' }

  return (
    <div className="dock-root lg:hidden print:hidden">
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
                onClick={go(item.href)}
                tabIndex={open ? 0 : -1}
                aria-current={item.active ? 'page' : undefined}
                className="dock-surface dock-item flex h-12 w-auto flex-row gap-2 rounded-full py-0 pr-4 pl-1.5 text-[14px]"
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
        <div ref={dockRef} data-slider={dockBox ? '' : undefined} className="dock-surface relative flex h-[72px] items-center justify-around rounded-[28px] px-1">
          <Pill box={dockBox} className="nav-pill-dock" />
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
