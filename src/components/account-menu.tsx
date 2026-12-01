'use client'

import { UserButton } from '@clerk/nextjs'
import { Smartphone } from 'lucide-react'
import { useHydrated } from '@/components/pwa/use-hydrated'

/**
 * The account menu: Clerk's UserButton plus the app's own per-device page
 * (/install — add to home screen + notifications). Linked here so it is always
 * reachable, even after someone turns the install hint off.
 *
 * Rendered only after hydration. Under the root layout's Suspense boundary a
 * slow page streams in AFTER Clerk's script has loaded, so the client renders
 * the button where the server rendered nothing — React error #418, and React
 * throws the streamed page away and re-renders it on the client. The
 * placeholder keeps the header from shifting.
 */
export function AccountMenu() {
  const hydrated = useHydrated()
  if (!hydrated) return <span className="size-7 rounded-full bg-muted" aria-hidden />
  return (
    <UserButton>
      <UserButton.MenuItems>
        <UserButton.Link
          label="App & notifications"
          labelIcon={<Smartphone className="size-4" />}
          href="/install"
        />
      </UserButton.MenuItems>
    </UserButton>
  )
}
