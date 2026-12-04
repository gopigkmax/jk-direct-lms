'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { card } from './home-blocks'

export interface ChartPoint {
  /** Under the axis: "Mon", "D12", "Maths". */
  label: string
  value: number
  /** On the pill above the point: "1.5h", "80%". */
  display: string
}

export interface ChartSeries {
  key: string
  label: string
  points: ChartPoint[]
  /** Top of the scale; defaults to the largest value. */
  max?: number
  /** Shown when the series has no points. */
  empty: string
}

const W = 300
const H = 150
const PAD = { top: 22, right: 14, bottom: 22, left: 14 }

/** A smooth path through the points (Catmull-Rom as cubic Béziers). */
function smooth(pts: [number, number][]) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d
}

/**
 * The statistics card: a title, tabs for each series, and a smooth line with the value on a pill
 * above each point and the labels along the bottom. The last point is the highlighted one.
 */
export function StatsChart({ title, series, bare = false }: { title?: string; series: ChartSeries[]; /** Inside another card: no frame of its own. */ bare?: boolean }) {
  const [key, setKey] = useState(series[0]?.key)
  const s = series.find((x) => x.key === key) ?? series[0]
  if (!s) return null
  const pts = s.points
  const max = Math.max(1, s.max ?? 0, ...pts.map((p) => p.value))
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const xy = pts.map((p, i): [number, number] => [PAD.left + (pts.length === 1 ? innerW / 2 : (i / (pts.length - 1)) * innerW), PAD.top + innerH - (p.value / max) * innerH])
  const line = smooth(xy)
  const area = xy.length > 1 ? `${line} L${xy.at(-1)![0]},${PAD.top + innerH} L${xy[0][0]},${PAD.top + innerH} Z` : ''
  // With many points, only every other label fits.
  const every = pts.length > 8 ? 2 : 1

  return (
    <section className={cn(!bare && card, !bare && 'p-4 sm:p-5')}>
      {title && <h2 className="text-base font-extrabold tracking-tight">{title}</h2>}
      {series.length > 1 && (
        <div className={cn('flex gap-1 rounded-full bg-[#f6f2e7] p-1', title && 'mt-3')} role="tablist">
          {series.map((x) => (
            <button
              key={x.key}
              type="button"
              role="tab"
              aria-selected={x.key === s.key}
              onClick={() => setKey(x.key)}
              className={cn('h-8 flex-1 rounded-full px-2 text-xs font-bold transition', x.key === s.key ? 'bg-[#14153b] text-white shadow-sm' : 'text-muted-foreground hover:text-foreground')}
            >
              {x.label}
            </button>
          ))}
        </div>
      )}

      {pts.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{s.empty}</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label={`${s.label}: ${pts.map((p) => `${p.label} ${p.display}`).join(', ')}`}>
          <defs>
            <linearGradient id="home-chart-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2757b8" stopOpacity="0.22" />
              <stop offset="1" stopColor="#2757b8" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((f) => (
            <line key={f} x1={PAD.left} x2={W - PAD.right} y1={PAD.top + innerH * f} y2={PAD.top + innerH * f} stroke="var(--jk-line)" strokeDasharray="3 4" />
          ))}
          {area && <path d={area} fill="url(#home-chart-fill)" />}
          {line && <path d={line} fill="none" stroke="#2757b8" strokeWidth="2.5" strokeLinecap="round" />}
          {xy.map(([x, y], i) => {
            const last = i === xy.length - 1
            const showPill = pts.length <= 8 || last || i % every === 0
            const text = pts[i].display
            const w = Math.max(22, text.length * 5.6 + 10)
            const px = Math.min(Math.max(x - w / 2, 0), W - w)
            return (
              <g key={i}>
                {showPill && (
                  <g>
                    <rect x={px} y={y - 21} width={w} height={14} rx={7} fill={last ? '#14153b' : 'var(--jk-card)'} stroke={last ? 'none' : 'var(--jk-line)'} />
                    <text x={px + w / 2} y={y - 11} textAnchor="middle" fontSize="8.5" fontWeight="800" fill={last ? '#f2b705' : 'var(--jk-ink)'}>
                      {text}
                    </text>
                  </g>
                )}
                <circle cx={x} cy={y} r={last ? 4.5 : 3.5} fill={last ? '#f2b705' : 'var(--jk-card)'} stroke={last ? '#14153b' : '#2757b8'} strokeWidth="2" />
                {i % every === 0 || last ? (
                  <text x={x} y={H - 6} textAnchor="middle" fontSize="8.5" fontWeight={last ? 800 : 600} fill={last ? 'var(--jk-ink)' : 'var(--jk-ink-3)'}>
                    {pts[i].label}
                  </text>
                ) : null}
              </g>
            )
          })}
        </svg>
      )}
    </section>
  )
}
