import type { ReactNode } from 'react'
import Link from 'next/link'

/**
 * The sign-in and sign-up pages: the "game style" night screen (dotted navy, a gold-edged card).
 * Desktop: the brand on the left, the card on the right. Phones: logo, wordmark and a gold hairline
 * centred above the card. The card itself is Clerk's, restyled by `authAppearance`.
 *
 * The wordmark is the brand's own: bold capitals, the R and E together in gold. Don't restyle it.
 */
export function AuthScreen({ eyebrow, children }: { eyebrow: string; children: ReactNode }) {
  return (
    <main className="auth-night relative min-h-dvh overflow-x-hidden text-white">
      <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col items-center justify-center gap-7 px-4 py-10 sm:px-6 lg:flex-row lg:justify-between lg:gap-16 lg:px-10">
        <div className="flex flex-col items-center text-center lg:flex-1 lg:items-start lg:text-left">
          {/* Phones: the logo in a glowing gold ring */}
          <span className="mb-3 flex size-14 items-center justify-center rounded-full bg-[#14153b] ring-2 ring-[#f2b705] shadow-[0_0_22px_rgba(242,183,5,0.35)] lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small local logo */}
            <img src="/brand/logo.png" alt="" width={48} height={48} className="size-12 rounded-full" />
          </span>
          <p className="mb-3 hidden text-xs font-bold tracking-[0.22em] text-[#f2b705] lg:block">{eyebrow}</p>
          <h1 className="text-[28px] leading-none font-extrabold tracking-tight whitespace-nowrap lg:text-6xl" aria-label="JK DIRECT">
            JK DI<span className="text-[#f2b705]">RE</span>CT
          </h1>
          <span className="mt-3 h-px w-28 bg-linear-to-r from-transparent via-[#f2b705]/80 to-transparent lg:hidden" aria-hidden />
          <span className="mt-6 hidden gap-2 lg:flex" aria-hidden>
            {[true, true, true, false, false].map((on, i) => (
              <span key={i} className={on ? 'h-1.5 w-8 rounded-full bg-[#f2b705]' : 'h-1.5 w-8 rounded-full bg-white/15'} />
            ))}
          </span>
        </div>
        <div className="flex w-full max-w-[400px] flex-col items-center gap-4">
          <div className="flex w-full justify-center">{children}</div>
          <p className="text-center text-xs text-white/60">
            By continuing you agree to our{' '}
            <Link href="/terms" className="text-[#f2b705] underline underline-offset-2">
              Terms
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="text-[#f2b705] underline underline-offset-2">
              Privacy
            </Link>
          </p>
        </div>
      </div>
    </main>
  )
}
