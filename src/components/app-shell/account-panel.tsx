'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useClerk, useUser } from '@clerk/nextjs'
import { CaretRight, DeviceMobile, GearSix, SignOut, UserCircle } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { useHydrated } from '@/components/pwa/use-hydrated'

/**
 * Phones and tablets: the avatar in the top bar opens the app's own account panel (instead of Clerk's
 * pop-up) — who you are, Settings (for people whose role can see it), App & notifications, your Clerk
 * account (name, email, sign-in methods) and Sign out. Desktop keeps the sidebar.
 */
export function AccountPanel({ name, email, canOpenSettings }: { name: string; email: string; canOpenSettings: boolean }) {
  const hydrated = useHydrated()
  const pathname = usePathname()
  const { user } = useUser()
  const clerk = useClerk()
  const [open, setOpen] = useState(false)

  // Close on route change (adjust state during render, no effect).
  const [seen, setSeen] = useState(pathname)
  if (seen !== pathname) {
    setSeen(pathname)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const initial = (name || email || '?').trim()[0]?.toUpperCase() ?? '?'
  // Only after hydration: Clerk's user (and its photo) exists only in the browser.
  const photo = hydrated ? user?.imageUrl : undefined
  const avatar = (size: string) => (
    <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#14153b] font-extrabold text-[#f2b705]', size)}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small avatar from Clerk's CDN
        <img src={photo} alt="" className="size-full object-cover" />
      ) : (
        initial
      )}
    </span>
  )

  const row = 'flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-semibold text-[#14153b] transition-colors hover:bg-[#F4F5FA] active:bg-[#EEF0F8]'
  const tile = 'flex size-8 shrink-0 items-center justify-center rounded-lg'

  return (
    <>
      <button
        type="button"
        aria-label="Your account"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex size-9 items-center justify-center rounded-full ring-2 ring-[#f2b705]/50 transition active:scale-95"
      >
        {avatar('size-8 text-sm')}
      </button>

      <div className={cn('fixed inset-0 z-40', open ? 'visible' : 'pointer-events-none invisible')} aria-hidden={!open}>
        <button type="button" tabIndex={-1} aria-label="Close" onClick={() => setOpen(false)} className={cn('absolute inset-0 bg-[#0b0c24]/45 backdrop-blur-[2px] transition-opacity', open ? 'opacity-100' : 'opacity-0')} />
        <div
          role="dialog"
          aria-label="Your account"
          className={cn(
            'absolute right-3 w-[min(20rem,calc(100vw-1.5rem))] origin-top-right overflow-hidden rounded-3xl bg-white shadow-[0_24px_60px_-20px_rgba(20,21,59,0.55)] ring-1 ring-[#E6E8F0] transition-[transform,opacity] duration-200',
            open ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
          )}
          style={{ top: 'calc(var(--view-as-h, 0px) + 4rem)' }}
        >
          {/* Who you are, on the app's navy */}
          <div className="flex items-center gap-3 bg-[#14153b] bg-[radial-gradient(90%_120%_at_100%_0%,rgba(242,183,5,0.16),transparent_60%)] px-4 py-4 text-white">
            <span className="rounded-full bg-linear-to-br from-[#ffd75a] via-[#f2b705] to-[#b8860b] p-[2px]">{avatar('size-12 text-lg')}</span>
            <span className="min-w-0">
              <span className="block truncate text-base font-extrabold">{name || 'You'}</span>
              <span className="block truncate text-xs text-white/60">{email}</span>
            </span>
          </div>

          <nav className="p-2" aria-label="Account">
            {canOpenSettings && (
              <Link href="/settings" tabIndex={open ? 0 : -1} className={row}>
                <span className={cn(tile, 'bg-[#EEF0F8] text-[#14153b]')}>
                  <GearSix weight="duotone" className="size-[18px]" />
                </span>
                Settings
                <CaretRight className="ml-auto size-4 text-[#8a8a9c]" aria-hidden />
              </Link>
            )}
            <Link href="/install" tabIndex={open ? 0 : -1} className={row}>
              <span className={cn(tile, 'bg-[#E8EEFB] text-[#1d3f87]')}>
                <DeviceMobile weight="duotone" className="size-[18px]" />
              </span>
              App &amp; notifications
              <CaretRight className="ml-auto size-4 text-[#8a8a9c]" aria-hidden />
            </Link>
            <button
              type="button"
              tabIndex={open ? 0 : -1}
              className={row}
              onClick={() => {
                setOpen(false)
                clerk.openUserProfile()
              }}
            >
              <span className={cn(tile, 'bg-[#F3EEE0] text-[#7a5a00]')}>
                <UserCircle weight="duotone" className="size-[18px]" />
              </span>
              My account
              <CaretRight className="ml-auto size-4 text-[#8a8a9c]" aria-hidden />
            </button>

            <div className="my-1.5 h-px bg-[#EEF0F5]" />

            <button type="button" tabIndex={open ? 0 : -1} className={cn(row, 'text-[#b3263a] hover:bg-[#FDECEE] active:bg-[#FDECEE]')} onClick={() => clerk.signOut({ redirectUrl: '/sign-in' })}>
              <span className={cn(tile, 'bg-[#FDECEE] text-[#b3263a]')}>
                <SignOut weight="duotone" className="size-[18px]" />
              </span>
              Sign out
            </button>
          </nav>
        </div>
      </div>
    </>
  )
}
