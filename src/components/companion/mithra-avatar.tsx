import { useId } from 'react'
import { cn } from '@/lib/utils'

export type MithraMood = 'listening' | 'thinking' | 'cheering'

/**
 * Mithra's face: a glass orb in the app's blue with a gold orbit ring, a visor and glowing eyes that
 * change with its mood. `animated` floats it and turns the ring a little (calm; off for reduced motion).
 */
export function MithraAvatar({ size = 48, mood = 'listening', animated = false, className }: { size?: number; mood?: MithraMood; animated?: boolean; className?: string }) {
  const raw = useId()
  const id = (name: string) => `${name}-${raw.replace(/:/g, '')}`
  const ref = (name: string) => `url(#${id(name)})`
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true" className={cn('shrink-0', animated && 'mithra-float', className)}>
      <defs>
        <radialGradient id={id('aura')} cx="50%" cy="52%" r="50%">
          <stop offset="0.55" stopColor="#8d9ae8" stopOpacity="0.45" />
          <stop offset="0.8" stopColor="#f2b705" stopOpacity="0.12" />
          <stop offset="1" stopColor="#f2b705" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id('body')} cx="36%" cy="30%" r="78%">
          <stop offset="0" stopColor="#e4e8ff" />
          <stop offset="0.22" stopColor="#9aa6f0" />
          <stop offset="0.5" stopColor="#5b6bc0" />
          <stop offset="0.8" stopColor="#2a2f78" />
          <stop offset="1" stopColor="#14163f" />
        </radialGradient>
        <radialGradient id={id('core')} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#c8f4ff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#c8f4ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('ring')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#b07a00" />
          <stop offset="0.45" stopColor="#ffe27a" />
          <stop offset="1" stopColor="#f2b705" />
        </linearGradient>
        <linearGradient id={id('visor')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b0c26" />
          <stop offset="1" stopColor="#1d2160" />
        </linearGradient>
        <filter id={id('glow')} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx="100" cy="102" r="98" fill={ref('aura')} />
      <g className={animated ? 'mithra-ring' : undefined}>
        <g transform="rotate(-16 100 108)">
          <path d="M14 108 A86 22 0 0 1 186 108" fill="none" stroke={ref('ring')} strokeWidth="5" strokeLinecap="round" opacity="0.55" />
        </g>
      </g>
      <circle cx="100" cy="100" r="62" fill={ref('body')} />
      <circle cx="104" cy="112" r="40" fill={ref('core')} />
      <path d="M62 74 A44 44 0 0 1 104 46 A52 52 0 0 0 72 86 Z" fill="#fff" opacity="0.55" />
      <rect x="60" y="80" width="80" height="42" rx="21" fill={ref('visor')} />
      <rect x="64" y="83" width="72" height="8" rx="4" fill="#fff" opacity="0.08" />
      {mood === 'listening' && (
        <g filter={ref('glow')} className={animated ? 'mithra-blink' : undefined}>
          <rect x="78" y="90" width="12" height="22" rx="6" fill="#bff3ff" />
          <rect x="110" y="90" width="12" height="22" rx="6" fill="#bff3ff" />
        </g>
      )}
      {mood === 'thinking' && (
        <>
          <g filter={ref('glow')}>
            <rect x="80" y="94" width="16" height="7" rx="3.5" fill="#bff3ff" />
            <rect x="108" y="90" width="16" height="7" rx="3.5" fill="#bff3ff" />
          </g>
          <circle cx="152" cy="54" r="5" fill="#ffe27a" />
          <circle cx="166" cy="40" r="3.5" fill="#ffe27a" opacity="0.8" />
          <circle cx="176" cy="28" r="2.5" fill="#ffe27a" opacity="0.6" />
        </>
      )}
      {mood === 'cheering' && (
        <g filter={ref('glow')}>
          <path d="M76 106 Q84 92 92 106 M108 106 Q116 92 124 106" fill="none" stroke="#ffe27a" strokeWidth="6" strokeLinecap="round" />
        </g>
      )}
      <path d="M88 134 Q100 142 112 134" fill="none" stroke="#e8ebff" strokeWidth="4.5" strokeLinecap="round" opacity="0.9" />
      <g className={animated ? 'mithra-ring' : undefined}>
        <g transform="rotate(-16 100 108)">
          <path d="M14 108 A86 22 0 0 0 186 108" fill="none" stroke={ref('ring')} strokeWidth="5" strokeLinecap="round" />
        </g>
      </g>
      <circle cx="171" cy="117" r="6" fill="#ffe27a" filter={ref('glow')} />
      <path d="M100 20 L104 32 L116 36 L104 40 L100 52 L96 40 L84 36 L96 32 Z" fill="#ffe27a" filter={ref('glow')} />
      <path d="M36 56 L38 62 L44 64 L38 66 L36 72 L34 66 L28 64 L34 62 Z" fill="#fff" opacity="0.7" />
      <path d="M164 160 L166 165 L171 167 L166 169 L164 174 L162 169 L157 167 L162 165 Z" fill="#fff" opacity="0.6" />
    </svg>
  )
}
