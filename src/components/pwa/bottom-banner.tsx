'use client'

import { cn } from '@/lib/utils'

/**
 * The one banner slot, bottom of the screen.
 *
 * There is exactly one because two fixed cards in the same corner overlap, and
 * because someone who is interrupted twice stops reading either. `UpdatePrompt`
 * owns the slot and hands it to the install hint when there is nothing to
 * update — of the two, a stale build is the one worth interrupting for.
 *
 * On a phone the banner is full width, so it is lifted clear of the MetaBuilder
 * chat launcher in the bottom-right corner; from `sm` it is a narrow centred card
 * and drops to the bottom edge. The offsets live in the `banner-slot` utility in
 * globals.css — if the app adds a bottom tab bar, lift it there. `z-[35]` sits
 * over sticky headers (`z-10`…`z-30`) and under drawers/dialogs (`z-40`+).
 */
export function BottomBanner({
  className,
  cardClassName,
  children,
}: {
  className?: string
  /** Overrides for the card itself (a smaller one, say). */
  cardClassName?: string
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        // `print:hidden` so a fixed banner is never printed onto a page someone
        // prints from inside the app (a report, an invoice).
        'banner-slot fixed inset-x-0 z-[35] px-4 pb-3 print:hidden sm:pb-4',
        className,
      )}
    >
      <div
        role="status"
        className={cn('mx-auto w-full max-w-md rounded-2xl border bg-background/95 p-4 shadow-lg backdrop-blur', cardClassName)}
      >
        {children}
      </div>
    </div>
  )
}

/**
 * Shared by both banners: full width and on its own row, off the screen edge.
 * An inline button sharing a line with the text sits exactly where the chat
 * widget's launcher is, which is how you build a button that swallows taps.
 */
export const bannerActionClass =
  'mt-3 block w-full rounded-xl bg-primary px-4 py-2.5 text-center text-sm font-semibold text-primary-foreground transition hover:opacity-90 active:opacity-80 disabled:opacity-70'
