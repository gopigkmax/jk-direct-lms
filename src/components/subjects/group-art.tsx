import type { SubjectGroup } from '@/modules/subjects/domain/subjects'

/**
 * Original line illustrations, one per area, drawn in `currentColor` so a card tints them with its
 * group colour. They sit behind a card's top panel at low opacity. Drawn here (no downloaded
 * images): crisp at any size, nothing to load, nothing to license.
 */
export function GroupArt({ group, className }: { group: SubjectGroup; className?: string }) {
  const common = { viewBox: '0 0 320 120', preserveAspectRatio: 'xMidYMid slice', className, fill: 'none', stroke: 'currentColor', 'aria-hidden': true } as const
  switch (group) {
    case 'Kerala':
      // Backwaters: palms leaning over the water, a kettuvallam, rippling waves.
      return (
        <svg {...common} strokeWidth="2.2" strokeLinecap="round">
          <path d="M0 92 Q20 86 40 92 T80 92 T120 92 T160 92 T200 92 T240 92 T280 92 T320 92" />
          <path d="M0 104 Q20 98 40 104 T80 104 T120 104 T160 104 T200 104 T240 104 T280 104 T320 104" opacity=".6" />
          <path d="M232 90 Q236 50 254 22" />
          <path d="M254 22 q-22 -4 -36 10 M254 22 q-6 -18 -24 -20 M254 22 q14 -16 34 -10 M254 22 q22 2 30 20 M254 22 q4 18 -6 34" />
          <path d="M282 90 Q284 64 296 46" opacity=".75" />
          <path d="M296 46 q-16 -2 -26 8 M296 46 q-2 -14 -16 -16 M296 46 q12 -10 26 -4 M296 46 q14 4 18 18" opacity=".75" />
          <path d="M150 84 q30 10 70 0 l-8 -10 h-52 z" fill="currentColor" fillOpacity=".25" />
          <path d="M168 74 q16 -14 36 0" />
        </svg>
      )
    case 'India':
      // A skyline of domes, arches and a minaret, with a rising sun.
      return (
        <svg {...common} strokeWidth="2.2" strokeLinejoin="round">
          <circle cx="250" cy="44" r="22" fill="currentColor" fillOpacity=".18" />
          <path d="M150 110 V78 h60 V110" />
          <path d="M156 78 q24 -46 48 0" fill="currentColor" fillOpacity=".15" />
          <path d="M180 32 v-10" strokeLinecap="round" />
          <path d="M170 110 v-16 q10 -12 20 0 v16" />
          <path d="M120 110 V58 h10 V110 M125 58 v-8" />
          <path d="M230 110 V58 h10 V110 M235 58 v-8" />
          <path d="M260 110 V86 h40 V110 M266 86 q14 -22 28 0" />
          <path d="M60 110 V90 h40 V110 M66 90 q14 -18 28 0" opacity=".6" />
        </svg>
      )
    case 'World':
      // A globe with meridians and parallels, and an orbit ring.
      return (
        <svg {...common} strokeWidth="2">
          <circle cx="250" cy="62" r="46" fill="currentColor" fillOpacity=".1" />
          <ellipse cx="250" cy="62" rx="20" ry="46" />
          <path d="M250 16 V108 M204 62 H296 M210 40 H290 M210 84 H290" />
          <ellipse cx="250" cy="62" rx="76" ry="16" transform="rotate(-18 250 62)" opacity=".55" />
          <circle cx="178" cy="78" r="4" fill="currentColor" />
          <path d="M40 30 h40 M30 44 h60 M50 58 h30" strokeLinecap="round" opacity=".4" />
        </svg>
      )
    case 'Science':
      // An atom's orbits beside a molecule of hexagons.
      return (
        <svg {...common} strokeWidth="2">
          <circle cx="252" cy="58" r="7" fill="currentColor" />
          <ellipse cx="252" cy="58" rx="54" ry="18" />
          <ellipse cx="252" cy="58" rx="54" ry="18" transform="rotate(60 252 58)" />
          <ellipse cx="252" cy="58" rx="54" ry="18" transform="rotate(-60 252 58)" />
          <path d="M120 70 l14 -8 14 8 v16 l-14 8 -14 -8 z M148 70 l14 -8 14 8 v16 l-14 8 -14 -8 z M134 46 l14 -8 14 8 v16" opacity=".6" />
          <circle cx="300" cy="22" r="3" fill="currentColor" />
          <circle cx="196" cy="104" r="3" fill="currentColor" />
        </svg>
      )
    case 'Aptitude':
      // Graph paper with shapes, a rising line and sums.
      return (
        <svg {...common} strokeWidth="2">
          <path d="M0 20 H320 M0 40 H320 M0 60 H320 M0 80 H320 M0 100 H320 M40 0 V120 M80 0 V120 M120 0 V120 M160 0 V120 M200 0 V120 M240 0 V120 M280 0 V120" strokeWidth=".8" opacity=".35" />
          <path d="M150 96 L190 70 L220 80 L270 34 L300 42" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M238 104 l22 -36 22 36 z" fill="currentColor" fillOpacity=".15" />
          <circle cx="300" cy="90" r="14" fill="currentColor" fillOpacity=".12" />
          <path d="M60 34 h16 M68 26 v16 M100 34 h16 M60 74 l14 14 M74 74 l-14 14" strokeLinecap="round" />
        </svg>
      )
    case 'Languages':
      // Letterforms floating: Latin and Malayalam, with quote marks.
      return (
        <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden fill="currentColor">
          <text x="182" y="96" fontSize="88" fontFamily="Georgia, serif" fontWeight="700" opacity=".55">
            Aa
          </text>
          <text x="268" y="70" fontSize="54" fontFamily="Manjari, sans-serif" fontWeight="700" opacity=".7">
            അ
          </text>
          <text x="120" y="44" fontSize="46" fontFamily="Georgia, serif" opacity=".35">
            “
          </text>
          <text x="140" y="112" fontSize="30" fontFamily="Manjari, sans-serif" opacity=".35">
            ക
          </text>
        </svg>
      )
    case 'Special topics':
      // A shield on radar rings with a diagonal hatch.
      return (
        <svg {...common} strokeWidth="2">
          <circle cx="256" cy="60" r="20" opacity=".7" />
          <circle cx="256" cy="60" r="38" opacity=".45" />
          <circle cx="256" cy="60" r="56" opacity=".25" />
          <path d="M256 36 l18 7 v14 q0 16 -18 25 q-18 -9 -18 -25 v-14 z" fill="currentColor" fillOpacity=".2" />
          <path d="M248 60 l6 6 10 -12" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M100 120 L160 0 M120 120 L180 0 M140 120 L200 0" strokeWidth="1" opacity=".3" />
        </svg>
      )
    default:
      // General: a burst of light and scattered dots.
      return (
        <svg {...common} strokeWidth="2" strokeLinecap="round">
          <circle cx="256" cy="58" r="18" fill="currentColor" fillOpacity=".18" />
          <path d="M256 22 v-12 M256 106 v-12 M220 58 h-12 M304 58 h-12 M231 33 l-8 -8 M289 91 l-8 -8 M281 33 l8 -8 M231 83 l-8 8" />
          <circle cx="150" cy="30" r="3" fill="currentColor" />
          <circle cx="182" cy="92" r="4" fill="currentColor" opacity=".6" />
          <circle cx="120" cy="80" r="2.5" fill="currentColor" opacity=".5" />
          <path d="M60 40 h50 M60 54 h70 M60 68 h40" opacity=".35" />
        </svg>
      )
  }
}
