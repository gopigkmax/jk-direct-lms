import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'

/**
 * The app's icon look outside the menu: a little 3D sticker, to sit with the task illustrations
 * (TaskArt). A rounded tile in a rich gradient, the glyph in solid white with its own shadow, a
 * light sheen across the top, a deeper shade along the bottom, and a soft coloured drop shadow.
 * Flat (no sheen) in the sidebar by design — this is for content.
 */
export const STICKER_TONES = {
  gold: ['#ffd75a', '#e09a00', '#b67c00'],
  amber: ['#ffc24a', '#e07a00', '#a85b00'],
  orange: ['#ff9a5c', '#e0531c', '#a83a10'],
  red: ['#ff7a6b', '#d9382a', '#9e2219'],
  pink: ['#f57aa9', '#cc2f72', '#93204f'],
  violet: ['#a688ff', '#6a46c8', '#4a2e96'],
  blue: ['#7aa3ff', '#2f5fcf', '#1d3f87'],
  teal: ['#4fd1d9', '#0e8aa3', '#0a5f72'],
  green: ['#4fd69c', '#16925f', '#0d6343'],
  ink: ['#5b5fb0', '#23255e', '#0f1030'],
} as const

export type StickerTone = keyof typeof STICKER_TONES

export function StickerIcon({ icon: Icon, tone, className }: { icon: PhosphorIcon; tone: StickerTone; className?: string }) {
  const [light, mid, dark] = STICKER_TONES[tone]
  return (
    <span
      className={cn('relative inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[30%] text-white', className)}
      style={{
        background: `linear-gradient(150deg, ${light} 0%, ${mid} 62%, ${dark} 100%)`,
        boxShadow: `0 7px 14px -7px ${mid}cc, inset 0 -3px 0 ${dark}55, inset 0 1px 0 rgba(255,255,255,0.45)`,
      }}
      aria-hidden
    >
      <span className="pointer-events-none absolute -top-[30%] left-[8%] h-[62%] w-[84%] rounded-[50%] bg-white/25 blur-[1px]" />
      <Icon weight="fill" className="relative size-[52%] drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.25)]" />
    </span>
  )
}
