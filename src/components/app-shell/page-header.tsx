import { ModuleHeader } from './module-ui'

/**
 * The header every module page opens with — now the module standard (see module-ui.tsx): the module's
 * coloured tile, eyebrow and title, and the page's main action on the right. `highlight` and
 * `malayalam` are kept so older call sites still compile; they no longer draw anything (no repeated
 * Malayalam heading, no filler line).
 */
export function PageHeader({
  href,
  title,
  action,
}: {
  /** The module's route; supplies the icon, colour and eyebrow. */
  href: string
  title: string
  highlight?: string
  malayalam?: string
  action?: React.ReactNode
}) {
  return <ModuleHeader href={href} title={title} right={action} />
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
