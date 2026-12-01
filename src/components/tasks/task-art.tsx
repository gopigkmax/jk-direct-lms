import { cn } from '@/lib/utils'
import type { TaskKind } from '@/modules/tasks/domain/task'

/**
 * The four weekly tasks as little illustrated stickers — gradients, depth and a soft shadow —
 * drawn for JK Direct instead of stock icons. Pure SVG, so they are crisp at any size.
 * Gradient ids are fixed per drawing; repeated copies define identical gradients, so sharing is fine.
 */
export function TaskArt({ kind, className }: { kind: TaskKind; className?: string }) {
  const cls = cn('shrink-0', className)
  switch (kind) {
    case 'current_affairs':
      return (
        <svg viewBox="0 0 64 64" className={cls} aria-hidden>
          <defs>
            <linearGradient id="ta-ca-back" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#6d97ee" />
              <stop offset="1" stopColor="#2449a3" />
            </linearGradient>
            <linearGradient id="ta-ca-page" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="1" stopColor="#e9eefb" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="58" rx="20" ry="3.2" fill="#14153b" opacity=".12" />
          <rect x="15" y="9" width="36" height="42" rx="6" transform="rotate(-9 33 30)" fill="url(#ta-ca-back)" />
          <rect x="12" y="11" width="38" height="44" rx="6" fill="url(#ta-ca-page)" stroke="#c9d5f2" />
          <rect x="17" y="16" width="28" height="5" rx="2.5" fill="#1d3f87" />
          <rect x="17" y="25" width="12" height="11" rx="2.5" fill="#f2b705" />
          <path d="M19 33 l3 -4 3 3 2 -2 2 3" fill="none" stroke="#a86a00" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="32" y="25" width="13" height="2.6" rx="1.3" fill="#9fb3e6" />
          <rect x="32" y="29.5" width="11" height="2.6" rx="1.3" fill="#9fb3e6" />
          <rect x="32" y="34" width="13" height="2.6" rx="1.3" fill="#9fb3e6" />
          <rect x="17" y="40" width="28" height="2.6" rx="1.3" fill="#c3cfee" />
          <rect x="17" y="45" width="20" height="2.6" rx="1.3" fill="#c3cfee" />
          <circle cx="47" cy="47" r="9" fill="#e0533d" stroke="#fff" strokeWidth="2" />
          <circle cx="47" cy="47" r="5.5" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.3" />
          <circle cx="47" cy="47" r="2.6" fill="#fff" />
        </svg>
      )
    case 'maths':
      return (
        <svg viewBox="0 0 64 64" className={cls} aria-hidden>
          <defs>
            <linearGradient id="ta-m-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffc24a" />
              <stop offset="1" stopColor="#df7d00" />
            </linearGradient>
            <linearGradient id="ta-m-screen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2a2d6b" />
              <stop offset="1" stopColor="#14153b" />
            </linearGradient>
          </defs>
          <ellipse cx="31" cy="58.5" rx="17" ry="3" fill="#14153b" opacity=".13" />
          <rect x="14" y="8" width="34" height="48" rx="8" fill="#b45f00" />
          <rect x="14" y="6" width="34" height="48" rx="8" fill="url(#ta-m-body)" />
          <rect x="16" y="8" width="30" height="6" rx="3" fill="#fff" opacity=".25" />
          <rect x="19" y="12" width="24" height="11" rx="3" fill="url(#ta-m-screen)" />
          <text x="40" y="21" textAnchor="end" fontSize="8.5" fontWeight="800" fill="#7ef0b6" fontFamily="ui-monospace, monospace">
            3.14
          </text>
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => (
              <rect key={`${r}${c}`} x={19 + c * 8.5} y={27 + r * 8} width="6.5" height="6" rx="2" fill={r === 2 && c === 2 ? '#14153b' : '#fff6e0'} />
            )),
          )}
          <text x="39.2" y="49" textAnchor="middle" fontSize="6" fontWeight="900" fill="#ffd75a" fontFamily="system-ui">
            =
          </text>
          <g fontWeight="900" fontFamily="system-ui">
            <circle cx="53" cy="14" r="7" fill="#fff" stroke="#f2b705" strokeWidth="1.5" />
            <text x="53" y="17.6" textAnchor="middle" fontSize="10" fill="#d98a00">
              ÷
            </text>
            <circle cx="9" cy="40" r="5.5" fill="#fff" stroke="#f2b705" strokeWidth="1.5" />
            <text x="9" y="43.3" textAnchor="middle" fontSize="9" fill="#d98a00">
              +
            </text>
          </g>
        </svg>
      )
    case 'vocabulary':
      return (
        <svg viewBox="0 0 64 64" className={cls} aria-hidden>
          <defs>
            <linearGradient id="ta-v-a" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#3cc48c" />
              <stop offset="1" stopColor="#0f6d4d" />
            </linearGradient>
            <linearGradient id="ta-v-b" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="1" stopColor="#e3f5ec" />
            </linearGradient>
          </defs>
          <ellipse cx="33" cy="58.5" rx="20" ry="3" fill="#14153b" opacity=".12" />
          <path d="M8 14 a8 8 0 0 1 8 -8 h20 a8 8 0 0 1 8 8 v14 a8 8 0 0 1 -8 8 h-14 l-8 7 v-7 a8 8 0 0 1 -6 -8 z" fill="url(#ta-v-a)" />
          <path d="M11 11 q2 -3 6 -3 h14" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="2.5" strokeLinecap="round" />
          <text x="18.5" y="25" textAnchor="middle" fontSize="15" fontWeight="900" fill="#fff" fontFamily="Georgia, serif">
            A
          </text>
          <path d="M56 30 a8 8 0 0 0 -8 -8 h-18 a8 8 0 0 0 -8 8 v12 a8 8 0 0 0 8 8 h12 l8 7 v-7 a8 8 0 0 0 6 -8 z" fill="url(#ta-v-b)" stroke="#b9e3cf" strokeWidth="1.5" />
          <text x="39" y="45" textAnchor="middle" fontSize="17" fontWeight="700" fill="#16825d" fontFamily="Manjari, sans-serif">
            അ
          </text>
          <path d="M53 8 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6 z" fill="#f2b705" />
        </svg>
      )
    case 'exam':
      return (
        <svg viewBox="0 0 64 64" className={cls} aria-hidden>
          <defs>
            <linearGradient id="ta-e-board" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#9a77f0" />
              <stop offset="1" stopColor="#4f2fae" />
            </linearGradient>
            <linearGradient id="ta-e-stamp" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffd75a" />
              <stop offset="1" stopColor="#e09a00" />
            </linearGradient>
            <linearGradient id="ta-e-pencil" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#ffcf3f" />
              <stop offset="1" stopColor="#f2a705" />
            </linearGradient>
          </defs>
          <ellipse cx="31" cy="58.5" rx="19" ry="3" fill="#14153b" opacity=".13" />
          <rect x="11" y="9" width="36" height="47" rx="7" fill="url(#ta-e-board)" />
          <rect x="15" y="14" width="28" height="38" rx="3.5" fill="#fff" />
          <rect x="21" y="6" width="16" height="8" rx="3" fill="#2c1a6b" />
          <rect x="24" y="8" width="10" height="3" rx="1.5" fill="#c9b8f7" />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <path d={`M18.5 ${23 + i * 8} l2 2 3.6 -4`} fill="none" stroke="#16825d" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="27" y={21.5 + i * 8} width={i === 1 ? 9 : 12} height="2.6" rx="1.3" fill="#d9cff7" />
            </g>
          ))}
          <circle cx="44" cy="43" r="10" fill="url(#ta-e-stamp)" stroke="#fff" strokeWidth="2.2" />
          <text x="44" y="47" textAnchor="middle" fontSize="10" fontWeight="900" fill="#14153b" fontFamily="system-ui">
            A+
          </text>
          <g transform="rotate(40 52 20)">
            <rect x="47" y="6" width="7" height="24" rx="1.5" fill="url(#ta-e-pencil)" />
            <rect x="47" y="4" width="7" height="4" rx="1.5" fill="#f08aa6" />
            <rect x="47" y="8" width="7" height="2" fill="#c9c9d6" />
            <path d="M47 30 l3.5 6 3.5 -6 z" fill="#f6d9a8" />
            <path d="M49.6 34.4 l0.9 1.6 0.9 -1.6 z" fill="#14153b" />
          </g>
        </svg>
      )
  }
}
