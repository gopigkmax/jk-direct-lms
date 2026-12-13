'use client'

import { useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { ChartLineUp } from '@phosphor-icons/react/dist/ssr'

/**
 * A section that stays folded until asked for, to keep the board short. A link to `#<id>` anywhere on
 * the page opens it and scrolls to it. Header: an icon tile, a short title (one line, never wraps
 * into the button), an optional second line, and a round open/close button.
 */
export function Fold({ id, title, sub, children }: { id: string; title: string; sub?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const open = () => {
      if (window.location.hash === `#${id}` && ref.current) {
        ref.current.open = true
        ref.current.scrollIntoView({ block: 'start' })
      }
    }
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [id])
  return (
    <details ref={ref} id={id} className="group scroll-mt-20 overflow-hidden rounded-3xl bg-surface shadow-soft">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors hover:bg-canvas sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--pc-em)_14%,transparent)] text-[color:var(--pc-em)]">
          <ChartLineUp weight="duotone" className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base leading-tight font-semibold text-fg">{title}</span>
          {sub && <span className="mt-0.5 block truncate text-xs font-semibold text-fg-2">{sub}</span>}
        </span>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-canvas text-fg transition group-open:bg-night group-open:text-on-night">
          <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
        </span>
      </summary>
      <div className="border-t border-border p-2 sm:p-3">{children}</div>
    </details>
  )
}
