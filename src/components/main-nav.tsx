'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useUnreadNotes } from '@/modules/intel/client/use-notes'
import { MetaBuilderMark } from '@/components/intel/metabuilder-mark'

// Primary nav. Add items here as the app grows — the responsive behavior
// (inline on desktop, collapsible menu on mobile) is handled for you, so a new
// link can never overflow a phone-width header.
const links = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/courses', label: 'Classes' },
]

// Shown only to super admins (src/modules/access). Appended, not in `links`,
// so it's gated by role rather than always visible.
const adminLink = { href: '/admin', label: 'Admin' }

// MetaBuilder Intelligence: shown with `intelligence:view`, with a count of new notes.
const intelLink = { href: '/intelligence', label: 'Intelligence' }

function NavLinks({
  pathname,
  onNavigate,
  className,
  isSuperAdmin,
  canSeeIntelligence,
}: {
  pathname: string
  onNavigate?: () => void
  className?: string
  isSuperAdmin?: boolean
  canSeeIntelligence?: boolean
}) {
  const unread = useUnreadNotes(Boolean(canSeeIntelligence))
  const visible = [...links, ...(canSeeIntelligence ? [intelLink] : []), ...(isSuperAdmin ? [adminLink] : [])]
  return (
    <>
      {visible.map((link) => {
        const active = pathname === link.href || pathname.startsWith(link.href + '/')
        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              active
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              className,
            )}
          >
            {link === intelLink && <MetaBuilderMark size={16} className="mr-1.5 inline-block align-[-3px]" />}
            {link.label}
            {link === intelLink && unread > 0 && (
              <span className="ml-1.5 inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </Link>
        )
      })}
    </>
  )
}

/** Desktop (≥ sm): links inline in the header bar. Hidden on mobile. */
export function MainNav({ isSuperAdmin, canSeeIntelligence }: { isSuperAdmin?: boolean; canSeeIntelligence?: boolean }) {
  const pathname = usePathname()
  return (
    <nav className="hidden items-center gap-1 sm:flex">
      <NavLinks pathname={pathname} isSuperAdmin={isSuperAdmin} canSeeIntelligence={canSeeIntelligence} />
    </nav>
  )
}

/**
 * Mobile (< sm): a hamburger toggle with a full-width dropdown panel. Rendered on
 * the LEFT of the header (before the logo). Hidden on desktop, where MainNav's
 * inline links take over.
 */
export function MobileNav({ isSuperAdmin, canSeeIntelligence }: { isSuperAdmin?: boolean; canSeeIntelligence?: boolean }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  // Close the menu on any route change so it never lingers open after navigating.
  // Resetting during render (vs. an effect) is React's recommended "adjust state
  // when a prop changes" pattern — no extra render pass.
  const [navPathname, setNavPathname] = useState(pathname)
  if (navPathname !== pathname) {
    setNavPathname(pathname)
    setOpen(false)
  }

  return (
    <div className="sm:hidden">
      <button
        type="button"
        aria-label="Toggle navigation menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
      >
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>

      {/* Dropdown panel — anchored to the sticky header (its positioning context).
          Full-bleed, with comfortable tap-height rows. */}
      {open && (
        <nav className="absolute inset-x-0 top-full border-b bg-background/95 backdrop-blur">
          <div className="mx-auto flex max-w-5xl flex-col gap-1 px-4 py-2">
            <NavLinks
              pathname={pathname}
              onNavigate={() => setOpen(false)}
              className="py-2.5"
              isSuperAdmin={isSuperAdmin}
              canSeeIntelligence={canSeeIntelligence}
            />
          </div>
        </nav>
      )}
    </div>
  )
}
