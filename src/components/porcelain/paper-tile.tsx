import Link from 'next/link'
import { cn } from '@/lib/utils'
import type { TaskKind } from '@/modules/tasks/domain/task'
import { PC, Sym, btnSoft, card, tint } from './ui'

export const KIND_LOOK: Record<TaskKind, { color: string; icon: React.ReactNode }> = {
  current_affairs: { color: PC.rose, icon: <Sym name="newspaper" /> },
  maths: { color: PC.tan, icon: <Sym name="calculate" /> },
  vocabulary: { color: PC.sky, icon: <Sym name="translate" /> },
  exam: { color: PC.em, icon: <Sym name="assignment" /> },
}

export interface PaperTileData {
  kind: TaskKind
  href: string
  title: string
  due: React.ReactNode
  /** The big number, and what it counts. */
  figure: string
  caption: React.ReactNode
  pct: number
  action: string
  /** A small pill in the corner, e.g. "2 to check". */
  badge?: string
}

/** One paper task: icon, name, the number that matters, a bar and one button. */
export function PaperTile({ kind, href, title, due, figure, caption, pct, action, badge, actions, note }: PaperTileData & { /** Replaces the single button (e.g. Upload). */ actions?: React.ReactNode; note?: React.ReactNode }) {
  const { color, icon } = KIND_LOOK[kind]
  return (
    <article className={cn(card, 'flex min-h-0 min-w-0 flex-col gap-2 p-4 max-sm:gap-1.5 max-sm:p-3')}>
      <div className="flex items-center gap-3 max-sm:gap-2">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl text-white max-sm:size-8 max-sm:rounded-xl" style={{ background: color }}>
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <Link href={href} className="block truncate text-[15px] font-extrabold hover:underline max-sm:text-[13px]" title={title}>
            {title}
          </Link>
          <span className="block truncate text-xs font-semibold text-fg-2 max-sm:text-[11px]">{due}</span>
        </span>
        {badge && <span className="shrink-0 rounded-full max-sm:hidden bg-night px-2 py-0.5 text-[11px] font-bold text-on-night">{badge}</span>}
      </div>
      <p className="flex items-end gap-2">
        <span className="text-3xl leading-none font-extrabold tabular-nums max-sm:text-2xl">{figure}</span>
        <span className="min-w-0 truncate text-xs font-semibold text-fg-2">{caption}</span>
        {badge && <span className="ml-auto shrink-0 rounded-full bg-night px-1.5 py-0.5 text-[10px] leading-none font-bold text-on-night sm:hidden">{badge}</span>}
      </p>
      <span className="block h-2 shrink-0 overflow-hidden rounded-full" style={{ background: tint(color, 16) }}>
        <span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
      </span>
      {note}
      <div className="mt-auto flex items-center gap-2 max-sm:flex-wrap max-sm:gap-1.5 max-sm:[&_button]:px-2.5 max-sm:[&_button]:text-xs">
        {actions ?? (
          <Link href={href} className={cn(btnSoft, 'min-h-9 flex-1 px-3 text-[13px] max-sm:px-2 max-sm:text-xs')} style={{ background: tint(color, 14) }}>
            {action}
          </Link>
        )}
      </div>
    </article>
  )
}
