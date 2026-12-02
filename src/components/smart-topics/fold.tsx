'use client'

import { useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'

/**
 * A section that stays folded until asked for, to keep the board short. A link to `#<id>` anywhere on
 * the page opens it and scrolls to it.
 */
export function Fold({ id, title, aside, children }: { id: string; title: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode }) {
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
    <details ref={ref} id={id} className="group scroll-mt-20 rounded-2xl bg-white ring-1 ring-[#E6E8F0]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="text-base font-extrabold">{title}</span>
        <span className="flex items-center gap-2 text-xs font-bold text-[#5f6178]">
          {aside}
          <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
        </span>
      </summary>
      <div className="px-2 pb-2 sm:px-3 sm:pb-3">{children}</div>
    </details>
  )
}
