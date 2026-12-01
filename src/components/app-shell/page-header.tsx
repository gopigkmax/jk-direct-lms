import { moduleFor } from './modules'

/**
 * The header every module page opens with: blue eyebrow, a big heading with one
 * highlighted word, a Malayalam sub-line, and room for the page's main action.
 * Mirrors the landing page's section headings.
 */
export function PageHeader({
  href,
  title,
  highlight,
  malayalam,
  action,
}: {
  /** The module's route; supplies the eyebrow and the description. */
  href: string
  title: string
  /** The word inside `title` that gets the yellow highlighter. */
  highlight?: string
  malayalam?: string
  action?: React.ReactNode
}) {
  const mod = moduleFor(href)
  const parts = highlight && title.includes(highlight) ? title.split(highlight) : null
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <span className="eyebrow">{mod.label}</span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          {parts ? (
            <>
              {parts[0]}
              <span className="hl">{highlight}</span>
              {parts.slice(1).join(highlight)}
            </>
          ) : (
            title
          )}
        </h1>
        {malayalam && <p className="ml mt-1 text-base text-muted-foreground">{malayalam}</p>}
        <p className="mt-1 text-sm text-muted-foreground">{mod.blurb}</p>
      </div>
      {action}
    </div>
  )
}

/** A taped sticker card with a small icon badge — the landing page's "01 / 02 / 03" cards. */
export function StickerCard({
  className = '',
  tilt,
  children,
}: {
  className?: string
  tilt?: 'left' | 'right'
  children: React.ReactNode
}) {
  const rot = tilt === 'left' ? '-rotate-[0.8deg]' : tilt === 'right' ? 'rotate-[0.8deg]' : ''
  return <div className={`sticker tape p-5 ${rot} ${className}`}>{children}</div>
}

/** "Sample data" ribbon: the module UIs are built ahead of their data. */
export function SampleNote() {
  return (
    <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-dashed border-[#e3d9bb] bg-[#fffdf5] px-3 py-1 text-xs text-muted-foreground">
      <span className="size-1.5 rounded-full bg-[#f2b705]" aria-hidden />
      Preview with sample content. Real data arrives as each module is built.
    </p>
  )
}

export function ProgressBar({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={`h-2.5 overflow-hidden rounded-full border border-[#14153b]/20 bg-[#fff1bf] ${className}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-[#14153b]" style={{ width: `${value}%` }} />
    </div>
  )
}
