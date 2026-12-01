import {
  Atom,
  Bank,
  BookOpenText,
  Books,
  Brain,
  Buildings,
  Calculator,
  CurrencyInr,
  Desktop,
  Flag,
  Flask,
  Gavel,
  GlobeHemisphereEast,
  HandHeart,
  Heartbeat,
  Hourglass,
  Leaf,
  Lightbulb,
  MapPin,
  MapTrifold,
  Mountains,
  Newspaper,
  Palette,
  Rocket,
  Scales,
  Scroll,
  ShareNetwork,
  ShieldCheck,
  Siren,
  SunHorizon,
  TextAa,
  Translate,
  Tree,
  Trophy,
  UsersFour,
} from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { duo, type AppIcon } from '@/components/icons'
import type { SubjectGroup } from '@/modules/subjects/domain/subjects'
import type { StickerTone } from '@/components/sticker-icon'

/** Each subject's picture (Phosphor, duotone by default). Keys are the `icon` names in the subjects domain. */
export const SUBJECT_ICONS: Record<string, AppIcon> = {
  scroll: duo(Scroll),
  map: duo(MapTrifold),
  sunrise: duo(SunHorizon),
  building: duo(Buildings),
  palette: duo(Palette),
  pin: duo(MapPin),
  landmark: duo(Bank),
  flag: duo(Flag),
  mountain: duo(Mountains),
  book: duo(BookOpenText),
  scale: duo(Scales),
  rupee: duo(CurrencyInr),
  hourglass: duo(Hourglass),
  globe: duo(GlobeHemisphereEast),
  network: duo(ShareNetwork),
  atom: duo(Atom),
  flask: duo(Flask),
  leaf: duo(Leaf),
  heart: duo(Heartbeat),
  rocket: duo(Rocket),
  calculator: duo(Calculator),
  brain: duo(Brain),
  letters: duo(TextAa),
  languages: duo(Translate),
  gavel: duo(Gavel),
  'hand-heart': duo(HandHeart),
  trees: duo(Tree),
  siren: duo(Siren),
  shield: duo(ShieldCheck),
  users: duo(UsersFour),
  monitor: duo(Desktop),
  news: duo(Newspaper),
  trophy: duo(Trophy),
  lightbulb: duo(Lightbulb),
}

const FALLBACK = duo(Books)

/**
 * One colour per group, so the list reads by area at a glance. `tile` is the icon tile's gradient,
 * `hex` its base colour for inline glows. Literal classes, so Tailwind sees them.
 */
export const GROUP_LOOK: Record<SubjectGroup, { solid: string; tile: string; soft: string; text: string; wash: string; hex: string }> = {
  Kerala: { solid: 'bg-[#16825d]', tile: 'from-[#34b27f] to-[#0e6b4b]', soft: 'bg-[#e2f4ec]', text: 'text-[#147251]', wash: 'from-[#e2f4ec]', hex: '#16825d' },
  India: { solid: 'bg-[#2757b8]', tile: 'from-[#5b86e0] to-[#1d4596]', soft: 'bg-[#e8eefb]', text: 'text-[#2757b8]', wash: 'from-[#e8eefb]', hex: '#2757b8' },
  World: { solid: 'bg-[#0e7490]', tile: 'from-[#2aa5c2] to-[#0b5d74]', soft: 'bg-[#e0f2f6]', text: 'text-[#0e6780]', wash: 'from-[#e0f2f6]', hex: '#0e7490' },
  Science: { solid: 'bg-[#6a46c8]', tile: 'from-[#8f6ee6] to-[#5434a8]', soft: 'bg-[#eee8fb]', text: 'text-[#5e3bb8]', wash: 'from-[#eee8fb]', hex: '#6a46c8' },
  Aptitude: { solid: 'bg-[#d98a00]', tile: 'from-[#f5b538] to-[#c27600]', soft: 'bg-[#fff2d4]', text: 'text-[#9a6200]', wash: 'from-[#fff2d4]', hex: '#d98a00' },
  Languages: { solid: 'bg-[#be185d]', tile: 'from-[#e0508c] to-[#9d1550]', soft: 'bg-[#fce7f1]', text: 'text-[#ad1656]', wash: 'from-[#fce7f1]', hex: '#be185d' },
  'Special topics': { solid: 'bg-[#c2410c]', tile: 'from-[#f07a45] to-[#a8360a]', soft: 'bg-[#fdece3]', text: 'text-[#b13c0b]', wash: 'from-[#fdece3]', hex: '#c2410c' },
  General: { solid: 'bg-[#14153b]', tile: 'from-[#3a3d7a] to-[#14153b]', soft: 'bg-[#ecedf5]', text: 'text-[#14153b]', wash: 'from-[#ecedf5]', hex: '#14153b' },
}

/**
 * Each pillar's own background: a top-to-bottom gradient from its area's colour family, a different
 * pair for every subject in the area (picked by its place in the area), so no two neighbours match.
 */
const PILLAR_TONES: Record<SubjectGroup, [string, string][]> = {
  Kerala: [['#22a06b', '#0b5a40'], ['#3d9c3f', '#1a4f1c'], ['#0f8a7e', '#064a43'], ['#2f8f5b', '#123d2a'], ['#57a23a', '#26511a'], ['#0d9488', '#0f4f4a']],
  India: [['#3d6fe0', '#1a3a85'], ['#5048e5', '#28237e'], ['#2a7fd4', '#173f73'], ['#3346c4', '#18205f'], ['#4a63d6', '#202f73'], ['#2563eb', '#172b6b']],
  World: [['#0d9cbf', '#0b4a5c'], ['#0f7f9c', '#073241'], ['#1588c9', '#0c3f66']],
  Science: [['#7c3aed', '#43198a'], ['#9b3ff0', '#55197f'], ['#6046e0', '#2c2178'], ['#a14fe8', '#5b1f86'], ['#5b5be0', '#26276e']],
  Aptitude: [['#f0a020', '#a35a00'], ['#e8820f', '#93410a']],
  Languages: [['#e0457f', '#7f1544'], ['#c22a8a', '#651249']],
  'Special topics': [['#f26b2a', '#94300c'], ['#e0453a', '#7c1b17'], ['#d4691b', '#7a3010'], ['#e8475f', '#82152f'], ['#cc8418', '#6e3a0b'], ['#f2804a', '#8f3a14']],
  General: [['#30348a', '#101133'], ['#3b4a66', '#111827'], ['#4b3f8f', '#1b1640'], ['#25507f', '#0c1d33']],
}

export function pillarBackground(group: SubjectGroup, indexInGroup: number): string {
  const tones = PILLAR_TONES[group]
  const [a, b] = tones[indexInGroup % tones.length]
  return `radial-gradient(120% 70% at 100% 0%, rgba(255,255,255,0.22), transparent 55%), linear-gradient(165deg, ${a} 0%, ${b} 100%)`
}

/**
 * A subject's icon: two-tone (a soft fill under the line) on a glossy gradient tile with a light
 * top edge, in its group's colour.
 */
export function SubjectIcon({ group, icon, className, iconClassName }: { group: SubjectGroup; icon: string; className?: string; iconClassName?: string }) {
  const Icon = SUBJECT_ICONS[icon] ?? FALLBACK
  const look = GROUP_LOOK[group]
  return (
    <span
      className={cn('relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-linear-to-br text-white', look.tile, className)}
      style={{ boxShadow: `0 8px 18px -8px ${look.hex}aa, inset 0 1px 0 rgba(255,255,255,0.35)` }}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-linear-to-b from-white/20 to-transparent" aria-hidden />
      <Icon className={cn('relative size-6', iconClassName)} />
    </span>
  )
}

/** The subject's icon drawn large and faint, as a watermark in a card's corner. */
export function SubjectWatermark({ icon, className }: { icon: string; className?: string }) {
  const Icon = SUBJECT_ICONS[icon] ?? FALLBACK
  return <Icon className={cn('pointer-events-none absolute', className)} weight="thin" />
}

/** Each area's sticker colour (StickerIcon), matching its pillar family. */
export const GROUP_TONE: Record<SubjectGroup, StickerTone> = {
  Kerala: 'green',
  India: 'blue',
  World: 'teal',
  Science: 'violet',
  Aptitude: 'amber',
  Languages: 'pink',
  'Special topics': 'orange',
  General: 'ink',
}
