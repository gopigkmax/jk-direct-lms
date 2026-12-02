'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, X } from 'lucide-react'
import { Receipt, ShieldCheck as PhShieldCheck } from '@phosphor-icons/react/dist/ssr'
import { duo, type AppIcon } from '@/components/icons'
import { cn } from '@/lib/utils'
import { MetaBuilderMark } from '@/components/intel/metabuilder-mark'
import { useUnreadNotes } from '@/modules/intel/client/use-notes'
import { MODULES, activeModuleHref } from './modules'

interface NavProps {
  /** Module hrefs this person may see (decided on the server). */
  allowed: string[]
  isSuperAdmin: boolean
  canSeeIntelligence: boolean
  account: React.ReactNode
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + '/')
}

/** The navy ground shared by the sidebar, the phone bar and the drawer: deep ink with a faint gold and blue light. */
const INK_BG =
  'bg-[#14153b] bg-[radial-gradient(120%_60%_at_0%_0%,rgba(242,183,5,0.10),transparent_55%),radial-gradient(90%_50%_at_100%_100%,rgba(39,87,184,0.28),transparent_60%)]'

/** The logo in a gold ring, the name, and the line under it. `compact` is the phone bar's size. */
function Brand({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  return (
    <Link href="/dashboard" onClick={onNavigate} className="group flex min-w-0 items-center gap-3" aria-label="JK Direct home">
      <span className={cn('relative shrink-0 rounded-full p-[2px]', 'bg-linear-to-br from-[#ffd75a] via-[#f2b705] to-[#b8860b] shadow-[0_4px_14px_-4px_rgba(242,183,5,0.55)]')}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo.png" alt="" width={44} height={44} className={cn('block rounded-full bg-[#14153b]', compact ? 'size-9' : 'size-11')} />
      </span>
      <span className="min-w-0 leading-none">
        {/* The brand wordmark exactly as on the logo and website: bold capitals, "RE" in gold. Don't restyle it. */}
        <span className={cn('block font-extrabold tracking-tight text-white', compact ? 'text-base' : 'text-lg')}>
          JK DI<span className="text-[#f2b705]">RE</span>CT
        </span>
        <span className={cn('mt-1 block tracking-[0.2em] text-white/50 uppercase', compact ? 'text-[9px]' : 'text-[10px]')}>Since 2019</span>
      </span>
    </Link>
  )
}

/**
 * One menu row. The icon sits on a flat tile (gold when selected); on hover the tile
 * lifts and the label nudges right. Rows fade in one after another (`index`), and the selected row
 * gets a gold edge that grows in.
 */
function Item({
  href,
  active,
  onNavigate,
  icon: Icon,
  index,
  children,
  badge,
}: {
  href: string
  active: boolean
  onNavigate?: () => void
  icon: AppIcon
  index: number
  children: React.ReactNode
  badge?: React.ReactNode
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      style={{ '--i': index } as React.CSSProperties}
      className={cn(
        'nav-item group relative flex h-11 items-center gap-3 overflow-hidden rounded-[14px] pr-3 pl-1.5 transition-[background-color,color] duration-200',
        active
          ? 'bg-white/[0.08] text-white'
          : 'text-white/[0.62] hover:bg-white/[0.055] hover:text-white',
      )}
    >
      {active && <span className="nav-marker absolute top-1/2 left-0 h-6 w-[3px] rounded-r-full bg-[#f2b705]" aria-hidden />}
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-[10px] transition-[transform,background-color] duration-300 ease-out group-hover:-translate-y-px group-hover:scale-[1.06]',
          active
            ? 'bg-[#f2b705] text-[#14153b]'
            : 'bg-white/[0.07] text-white/75 group-hover:bg-white/[0.11] group-hover:text-white',
        )}
      >
        <Icon className="size-[19px]" weight={active ? 'fill' : 'duotone'} />
      </span>
      <span className={cn('display truncate text-[14.5px] tracking-[-0.01em] transition-transform duration-300 ease-out group-hover:translate-x-0.5', active ? 'font-bold' : 'font-medium')}>{children}</span>
      {badge && <span className="ml-auto">{badge}</span>}
    </Link>
  )
}

const AdminIcon = duo(PhShieldCheck)
const OrdersIcon = duo(Receipt)

/** The MetaBuilder mark as a menu icon (it draws its own colours). */
function IntelIcon() {
  return <MetaBuilderMark size={17} />
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="px-2 pt-1 pb-2 text-[10px] font-bold tracking-[0.2em] text-white/35 uppercase">{children}</p>
}

function SidebarBody({ allowed, isSuperAdmin, canSeeIntelligence, account, onNavigate }: NavProps & { onNavigate?: () => void }) {
  const pathname = usePathname()
  const unread = useUnreadNotes(canSeeIntelligence)
  // The shop is "Purchases" for students; the director (super admin) gets "Orders" in its place — the orders
  // received, at /purchases/admin.
  const modules = MODULES.filter((m) => allowed.includes(m.href)).map((m) =>
    m.href === '/purchases' && isSuperAdmin ? { ...m, href: '/purchases/admin', label: 'Orders', icon: OrdersIcon } : m,
  )
  return (
    <div className="flex h-full flex-col text-white">
      <div className="px-5 pt-6 pb-5">
        <Brand onNavigate={onNavigate} />
      </div>
      <div className="mx-5 h-px bg-linear-to-r from-white/15 via-white/10 to-transparent" aria-hidden />

      <nav className="flex-1 overflow-y-auto px-3 pt-5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Main">
        <div className="space-y-1">
          {modules.map((m, i) => (
            <Item
              key={m.href}
              href={m.href}
              active={activeModuleHref(pathname) === (m.href === '/purchases/admin' ? '/purchases' : m.href)}
              onNavigate={onNavigate}
              icon={m.icon}
              index={i}
              badge={
                m.featured ? (
                  <span className="rounded-full bg-[#f2b705]/15 px-2 py-0.5 text-[9px] font-bold tracking-wider text-[#f2b705] uppercase ring-1 ring-[#f2b705]/35">90 days</span>
                ) : undefined
              }
            >
              {m.label}
            </Item>
          ))}
        </div>

        {(isSuperAdmin || canSeeIntelligence) && (
          <div className="mt-6">
            <SectionLabel>Manage</SectionLabel>
            <div className="space-y-1">
              {isSuperAdmin && (
                <Item href="/admin" active={isActive(pathname, '/admin')} onNavigate={onNavigate} icon={AdminIcon} index={modules.length}>
                  Admin
                </Item>
              )}
              {canSeeIntelligence && (
                <Item
                  href="/intelligence"
                  active={isActive(pathname, '/intelligence')}
                  onNavigate={onNavigate}
                  icon={IntelIcon}
                  index={modules.length + 1}
                  badge={unread > 0 ? <span className="rounded-full bg-[#f2b705] px-1.5 py-0.5 text-[10px] font-bold text-[#14153b]">{unread > 99 ? '99+' : unread}</span> : undefined}
                >
                  Intelligence
                </Item>
              )}
            </div>
          </div>
        )}
      </nav>

      <div className="p-3">
        <div className="rounded-2xl bg-white/[0.06] p-3 ring-1 ring-white/10">{account}</div>
      </div>
    </div>
  )
}

/** Desktop (>= lg): fixed navy sidebar. */
export function Sidebar(props: NavProps) {
  return (
    <aside className={cn('fixed bottom-0 left-0 z-20 hidden w-64 border-r border-white/5 lg:block', INK_BG)} style={{ top: 'var(--view-as-h, 0px)' }}>
      <SidebarBody {...props} />
    </aside>
  )
}

/** Phones and tablets (< lg): a navy top bar with the brand and the menu button, and a slide-over drawer. */
export function MobileBar(props: NavProps) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  // Close the drawer on route change (adjust state during render, no effect).
  const [seen, setSeen] = useState(pathname)
  if (seen !== pathname) {
    setSeen(pathname)
    setOpen(false)
  }
  const currentHref = activeModuleHref(pathname)
  const current = MODULES.find((m) => m.href === currentHref)
  return (
    <div className="lg:hidden">
      <header
        className={cn(
          'sticky top-[var(--view-as-h,0px)] z-20 flex h-14 items-center justify-between gap-3 px-4 shadow-[0_6px_20px_-12px_rgba(20,21,59,0.8)]',
          INK_BG,
        )}
      >
        <Brand compact />
        <div className="flex items-center gap-2">
          {current && current.href !== '/dashboard' && (
            <span className="hidden max-w-[9rem] truncate rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/85 min-[400px]:inline-block">{pathname.startsWith('/purchases/admin') ? 'Orders' : current.label}</span>
          )}
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="inline-flex size-10 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-white/10 transition-colors hover:bg-white/15 active:scale-95"
          >
            <Menu className="size-5" aria-hidden />
          </button>
        </div>
      </header>

      <div className={cn('fixed inset-0 z-40', open ? 'visible' : 'pointer-events-none invisible')} aria-hidden={!open}>
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          aria-label="Close menu"
          onClick={() => setOpen(false)}
          className={cn('absolute inset-0 bg-[#0b0c24]/60 backdrop-blur-sm transition-opacity', open ? 'opacity-100' : 'opacity-0')}
        />
        <div
          className={cn(
            'absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-hidden rounded-r-3xl shadow-2xl transition-transform duration-300 ease-out',
            INK_BG,
            open ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute top-6 right-4 z-10 inline-flex size-9 items-center justify-center rounded-xl bg-white/10 text-white/80 hover:bg-white/15"
          >
            <X className="size-5" aria-hidden />
          </button>
          {/* Keyed on open, so the rows fade in again each time the menu slides out. */}
          <SidebarBody key={open ? 'open' : 'shut'} {...props} onNavigate={() => setOpen(false)} />
        </div>
      </div>
    </div>
  )
}
