import { Exam } from '@phosphor-icons/react/dist/ssr'
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { StickerIcon, type StickerTone } from '@/components/sticker-icon'
import { DetailHero, HeroChip, Window } from '@/components/app-shell/detail-ui'

export const ACCENT = 'bg-[#14153b]'
/** Previous year papers' colour. */
export const EXAM_HEX = '#c2412d'

/** The exam's hero (the detail standard), shared by the previous-paper pages. */
export function ExamHead({
  back,
  backLabel,
  kicker,
  title,
  right,
  chips,
  children,
}: {
  back: string
  backLabel: string
  kicker: string
  title: string
  right?: React.ReactNode
  chips?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <DetailHero
      back={{ href: back, label: backLabel }}
      hex={EXAM_HEX}
      art={<StickerIcon icon={Exam} tone="gold" className="size-14 sm:size-16" />}
      eyebrow={kicker}
      title={title}
      right={right}
      chips={chips}
      backdrop={<Exam weight="duotone" className="pointer-events-none absolute -right-4 -bottom-10 -z-10 size-44 rotate-12 text-[#14153b] opacity-[0.06]" aria-hidden />}
    >
      {children}
    </DetailHero>
  )
}

/** A window with a sticker in its title bar. */
export function Panel({ title, icon, tone = 'gold', right, className, children }: { title: string; icon: PhosphorIcon; tone?: StickerTone; right?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <Window title={title} icon={<StickerIcon icon={icon} tone={tone} className="size-8" />} right={right} className={className}>
      {children}
    </Window>
  )
}

export function Chip({ children, tone = 'plain' }: { children: React.ReactNode; tone?: 'plain' | 'live' | 'draft' }) {
  return <HeroChip tone={tone}>{children}</HeroChip>
}
