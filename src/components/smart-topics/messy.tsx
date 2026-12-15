import { cn } from '@/lib/utils'

export type MessyPose = 'wave' | 'point' | 'cheer' | 'think' | 'book' | 'hold'

const SKIN = '#FFDCC0'
const SHADE = '#F2C1A0'
const HAIR = '#3A2418'
const SHIRT = '#D62F2F'
const LINE = '#1a1f2b'
const PACK = 'var(--pc-em)'
const STRAP = '#0a1a3f'

/** Where each arm goes: the path from the shoulder, and where its hand ends. */
type Arm = [path: string, x: number, y: number]
const LEFT: Arm = ['M62 140 Q50 156 49 174', 49, 178]

const ARMS: Record<MessyPose, Arm[]> = {
  wave: [LEFT, ['M118 138 Q142 132 146 104', 147, 98]],
  point: [LEFT, ['M118 140 Q138 142 156 130', 161, 127]],
  cheer: [['M62 138 Q40 128 34 102', 33, 96], ['M118 138 Q140 128 146 102', 147, 96]],
  think: [LEFT],
  // Both hands up, gripping whatever is just above his head.
  hold: [['M62 138 Q4 98 20 -38', 20, -38], ['M118 138 Q176 98 160 -38', 160, -38]],
  book: [['M62 140 Q52 164 74 166', 76, 166], ['M118 140 Q128 164 106 166', 104, 166]],
}

/** Messy, the study buddy: a little boy with a mushroom haircut, a red shirt and a school bag. */
export function Messy({ pose, className }: { pose: MessyPose; className?: string }) {
  const mouth =
    pose === 'cheer' || pose === 'hold' ? (
      <path d="M78 100 Q90 116 102 100 Z" fill="#9B2D3A" />
    ) : pose === 'wave' ? (
      <path d="M80 101 Q90 112 100 101 Z" fill="#9B2D3A" />
    ) : (
      <path d={pose === 'think' ? 'M84 105 Q90 102 96 105' : 'M81 102 Q90 110 99 102'} fill="none" stroke="#9B2D3A" strokeWidth="2.8" strokeLinecap="round" />
    )
  return (
    <svg viewBox="0 12 180 196" role="img" aria-label="Messy, your study buddy" className={cn('tour-buddy', className)}>
      <ellipse cx="90" cy="199" rx="36" ry="6" fill={LINE} opacity="0.14" />
      {/* The body is drawn small under a full-size head, so he reads as a little child. */}
      <g transform="translate(90 122) scale(0.78 0.66) translate(-90 -122)">
        <rect x="48" y="128" width="84" height="62" rx="22" fill={PACK} />
        <rect x="56" y="166" width="68" height="20" rx="9" fill={STRAP} />
        <path d="M76 188 L73 226 M104 188 L107 226" stroke={SKIN} strokeWidth="11" strokeLinecap="round" />
        <path d="M68 178 L112 178 L116 204 L95 204 L90 192 L85 204 L64 204 Z" fill="#2B4C7E" />
        <ellipse cx="70" cy="232" rx="13" ry="8" fill="#fff" stroke={LINE} strokeWidth="2.4" />
        <ellipse cx="110" cy="232" rx="13" ry="8" fill="#fff" stroke={LINE} strokeWidth="2.4" />
        <path d="M66 134 Q90 122 114 134 L118 182 Q90 190 62 182 Z" fill="#E53935" />
        <path d="M70 134 L74 178 M110 134 L106 178" stroke={STRAP} strokeWidth="7" strokeLinecap="round" />
        <path d="M80 128 L90 140 L100 128" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        {ARMS[pose].map(([d, x, y], i) => (
          <g key={d} className={pose === 'wave' && i === 1 ? 'tour-wave' : undefined}>
            <path d={d} fill="none" stroke={SHIRT} strokeWidth="11" strokeLinecap="round" />
            <circle cx={x} cy={y} r="7.5" fill={SKIN} />
          </g>
        ))}
        {pose === 'book' && (
          <g>
            <path d="M70 152 L90 157 L110 152 L110 176 L90 181 L70 176 Z" fill="#fff" stroke={STRAP} strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M90 157 L90 181" stroke={STRAP} strokeWidth="2" />
          </g>
        )}
      </g>
      <rect x="83" y="112" width="14" height="18" rx="6" fill={SHADE} />
      <circle cx="52" cy="88" r="7" fill={SHADE} />
      <circle cx="128" cy="88" r="7" fill={SHADE} />
      <path d="M55 70 Q55 122 90 122 Q125 122 125 70 Q125 44 90 44 Q55 44 55 70 Z" fill={SKIN} />
      {/* One round bowl of hair, a straight fringe and a single small triangle in the middle. */}
      <path d="M44 82 C44 44 64 22 90 22 C116 22 136 44 136 82 Q130 87 122 83 L120 69 L97 68 L90 57 L83 68 L60 69 L58 83 Q50 87 44 82 Z" fill={HAIR} />
      <path d="M59 45 Q70 31 90 30" fill="none" stroke="#6A4630" strokeWidth="6" strokeLinecap="round" opacity="0.75" />
      {pose === 'cheer' ? (
        <path d="M69 86 Q75 78 81 86 M99 86 Q105 78 111 86" fill="none" stroke="#24150E" strokeWidth="3.4" strokeLinecap="round" />
      ) : (
        <g className="tour-blink">
          {[75, 105].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="85" rx="5.4" ry="6.6" fill="#24150E" />
              <circle cx={x + 1.8} cy="82.4" r="1.9" fill="#fff" />
            </g>
          ))}
        </g>
      )}
      <ellipse cx="66" cy="98" rx="6.5" ry="4" fill="#F28B8B" opacity="0.55" />
      <ellipse cx="114" cy="98" rx="6.5" ry="4" fill="#F28B8B" opacity="0.55" />
      <path d="M89 92 Q93 96 89 97" fill="none" stroke="#D99B7C" strokeWidth="2" strokeLinecap="round" />
      {mouth}
      {/* Hand on chin: drawn over the face. */}
      {pose === 'think' && (
        <g>
          <path d="M106 134 Q132 156 108 130" fill="none" stroke={SHIRT} strokeWidth="9" strokeLinecap="round" />
          <circle cx="104" cy="122" r="6.5" fill={SKIN} />
        </g>
      )}
    </svg>
  )
}
