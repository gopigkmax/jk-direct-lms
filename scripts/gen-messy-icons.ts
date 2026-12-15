/**
 * Draws Messy, the study buddy, as the little pictures that sit beside a push notification
 * (public/messy/<pose>.png, 192px). The drawing is the same one as src/components/smart-topics/messy.tsx
 * (a still frame of each pose); keep the two in step if Messy changes.
 *
 *   npm run gen:messy-icons
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const SKIN = '#FFDCC0'
const SHADE = '#F2C1A0'
const HAIR = '#3A2418'
const SHIRT = '#D62F2F'
const PACK = '#1e3a8a'
const STRAP = '#0a1a3f'

type Arm = [path: string, x: number, y: number]
const LEFT: Arm = ['M62 140 Q50 156 49 174', 49, 178]
const ARMS: Record<string, Arm[]> = {
  wave: [LEFT, ['M118 138 Q142 132 146 104', 147, 98]],
  point: [LEFT, ['M118 140 Q138 142 156 130', 161, 127]],
  cheer: [['M62 138 Q40 128 34 102', 33, 96], ['M118 138 Q140 128 146 102', 147, 96]],
  think: [LEFT],
}

function messy(pose: string): string {
  const mouth =
    pose === 'cheer'
      ? '<path d="M78 100 Q90 116 102 100 Z" fill="#9B2D3A"/>'
      : pose === 'wave'
        ? '<path d="M80 101 Q90 112 100 101 Z" fill="#9B2D3A"/>'
        : `<path d="${pose === 'think' ? 'M84 105 Q90 102 96 105' : 'M81 102 Q90 110 99 102'}" fill="none" stroke="#9B2D3A" stroke-width="2.8" stroke-linecap="round"/>`
  const arms = ARMS[pose]
    .map(([d, x, y]) => `<g><path d="${d}" fill="none" stroke="${SHIRT}" stroke-width="11" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="7.5" fill="${SKIN}"/></g>`)
    .join('')
  const eyes =
    pose === 'cheer'
      ? '<path d="M69 86 Q75 78 81 86 M99 86 Q105 78 111 86" fill="none" stroke="#24150E" stroke-width="3.4" stroke-linecap="round"/>'
      : [75, 105].map((x) => `<ellipse cx="${x}" cy="85" rx="5.4" ry="6.6" fill="#24150E"/><circle cx="${x + 1.8}" cy="82.4" r="1.9" fill="#fff"/>`).join('')
  const think =
    pose === 'think'
      ? `<path d="M106 134 Q132 156 108 130" fill="none" stroke="${SHIRT}" stroke-width="9" stroke-linecap="round"/><circle cx="104" cy="122" r="6.5" fill="${SKIN}"/>`
      : ''
  return (
    `<g transform="translate(90 122) scale(0.78 0.66) translate(-90 -122)"><rect x="48" y="128" width="84" height="62" rx="22" fill="${PACK}"/><rect x="56" y="166" width="68" height="20" rx="9" fill="${STRAP}"/>` +
    `<path d="M76 188 L73 226 M104 188 L107 226" stroke="${SKIN}" stroke-width="11" stroke-linecap="round"/><path d="M68 178 L112 178 L116 204 L95 204 L90 192 L85 204 L64 204 Z" fill="#2B4C7E"/>` +
    `<path d="M66 134 Q90 122 114 134 L118 182 Q90 190 62 182 Z" fill="#E53935"/><path d="M70 134 L74 178 M110 134 L106 178" stroke="${STRAP}" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="M80 128 L90 140 L100 128" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${arms}</g>` +
    `<rect x="83" y="112" width="14" height="18" rx="6" fill="${SHADE}"/><circle cx="52" cy="88" r="7" fill="${SHADE}"/><circle cx="128" cy="88" r="7" fill="${SHADE}"/>` +
    `<path d="M55 70 Q55 122 90 122 Q125 122 125 70 Q125 44 90 44 Q55 44 55 70 Z" fill="${SKIN}"/>` +
    `<path d="M44 82 C44 44 64 22 90 22 C116 22 136 44 136 82 Q130 87 122 83 L120 69 L97 68 L90 57 L83 68 L60 69 L58 83 Q50 87 44 82 Z" fill="${HAIR}"/>` +
    `<path d="M59 45 Q70 31 90 30" fill="none" stroke="#6A4630" stroke-width="6" stroke-linecap="round" opacity="0.75"/>${eyes}` +
    `<ellipse cx="66" cy="98" rx="6.5" ry="4" fill="#F28B8B" opacity="0.55"/><ellipse cx="114" cy="98" rx="6.5" ry="4" fill="#F28B8B" opacity="0.55"/>` +
    `<path d="M89 92 Q93 96 89 97" fill="none" stroke="#D99B7C" stroke-width="2" stroke-linecap="round"/>${mouth}${think}`
  )
}

const out = join(process.cwd(), 'public', 'messy')
mkdirSync(out, { recursive: true })
for (const pose of Object.keys(ARMS)) {
  // A soft square, Messy standing in it: his arms (up to x=161) and head fit inside the 180-wide frame.
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192">' +
    '<rect width="192" height="192" rx="40" fill="#EEF0F8"/>' +
    `<svg x="8" y="6" width="176" height="180" viewBox="0 12 180 196">${messy(pose)}</svg></svg>`
  await sharp(Buffer.from(svg)).png().toFile(join(out, `${pose}.png`))
  console.log(`wrote public/messy/${pose}.png`)
}
