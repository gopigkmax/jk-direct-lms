import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Exam } from '@phosphor-icons/react/dist/ssr'
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { StickerIcon, type StickerTone } from '@/components/sticker-icon'
import { cn } from '@/lib/utils'

export const ACCENT = 'bg-[#14153b]'

/** The back pill and the exam's header card, shared by the previous-paper pages. */
export function ExamHead({ back, backLabel, kicker, title, children }: { back: string; backLabel: string; kicker: string; title: string; children?: React.ReactNode }) {
  return (
    <>
      <Link href={back} className="mb-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-muted-foreground shadow-[0_0_0_1px_#e6e8f0] hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {backLabel}
      </Link>
      <section className="relative isolate overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#fff6dc_0%,#fdf0f0_50%,#eef2fc_100%)] p-4 shadow-[0_0_0_1px_#e6e8f0,0_10px_28px_-20px_rgba(20,21,59,0.35)] sm:p-6">
        <Exam weight="duotone" className="pointer-events-none absolute -right-6 -bottom-8 -z-10 size-44 rotate-12 text-[#14153b] opacity-[0.07]" aria-hidden />
        <div className="flex items-center gap-3.5 sm:gap-4">
          <StickerIcon icon={Exam} tone="gold" className="size-14 sm:size-16" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold tracking-[0.16em] text-[#c2412d] uppercase">{kicker}</p>
            <h1 className="mt-0.5 truncate text-[24px] leading-tight font-black tracking-[-0.03em] sm:text-[30px]">{title}</h1>
          </div>
        </div>
        {children && <div className="mt-4">{children}</div>}
      </section>
    </>
  )
}

/** A white card with a navy header bar. */
export function Panel({ title, icon, tone = 'gold', right, className, children }: { title: string; icon: PhosphorIcon; tone?: StickerTone; right?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn('overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_#e6e8f0,0_10px_28px_-20px_rgba(20,21,59,0.35)]', className)}>
      <header className="flex items-center gap-3 bg-[#14153b] px-4 py-2.5 text-white sm:px-5">
        <StickerIcon icon={icon} tone={tone} className="size-8" />
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-extrabold tracking-tight">{title}</h2>
        {right}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}

export function Chip({ children, tone = 'plain' }: { children: React.ReactNode; tone?: 'plain' | 'live' | 'draft' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold',
        tone === 'plain' && 'bg-white/80 ring-1 ring-[#ece6d6]',
        tone === 'live' && 'bg-emerald-100 text-emerald-800',
        tone === 'draft' && 'bg-[#f2b705]/30 text-[#6b4f00]',
      )}
    >
      {children}
    </span>
  )
}
