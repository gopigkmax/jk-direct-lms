import { cn } from '@/lib/utils'

/**
 * The one place page width + horizontal gutter are defined. Use it for every
 * page shell (header bar, main content, footer) instead of re-deriving
 * `mx-auto max-w-5xl px-...` inline — change the responsive rules here and the
 * whole app follows.
 *
 * Mobile-first: a comfortable 16px gutter on phones (`px-4`), widening to 24px
 * from the `sm` breakpoint up. Override width per-page with `className`
 * (e.g. `max-w-3xl` for a reading column) — the gutter stays consistent.
 */
export function PageContainer({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('mx-auto w-full max-w-5xl px-4 sm:px-6', className)}>{children}</div>
  )
}
