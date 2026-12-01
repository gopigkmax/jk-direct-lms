import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

/**
 * The way back, on every Smart Topics screen: a clear button with an arrow (not a tiny text link), at the top of
 * the page. It sits IN the page (not pinned), so it can never float over the handwritten notes while you read.
 * `children` are actions placed on the right.
 */
export function BackBar({ href, label, children }: { href: string; label: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3 py-2">
      <Link
        href={href}
        className="group inline-flex h-11 items-center gap-3 rounded-full border border-border bg-white/95 py-1 pr-5 pl-1.5 text-sm font-bold text-foreground backdrop-blur transition-colors hover:bg-muted"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-foreground text-background transition-transform group-hover:-translate-x-0.5">
          <ArrowLeft className="size-5" aria-hidden />
        </span>
        {label}
      </Link>
      {children}
    </div>
  )
}
