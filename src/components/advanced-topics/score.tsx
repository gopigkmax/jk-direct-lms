/** Small pieces that show how an exam went. */

/** Green, gold or red for how well: classes, so the dark theme lightens them. */
export const tone = (pct: number) => (pct >= 70 ? 'text-emerald-700' : pct >= 40 ? 'text-amber-700' : 'text-red-700')

/** The percentage inside a ring filled that far. */
export function Ring({ pct }: { pct: number }) {
  return (
    <span className="relative flex size-14 shrink-0 items-center justify-center">
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.4" stroke="currentColor" className="opacity-10" />
        <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.4" strokeLinecap="round" stroke="currentColor" className={tone(pct)} strokeDasharray={`${Math.max(0, Math.min(100, pct))} 100`} />
      </svg>
      <b className="text-sm font-extrabold tabular-nums">{pct}%</b>
    </span>
  )
}

/** One bar split into right, wrong and blank, with the counts under it. */
export function SplitBar({ right, wrong, blank }: { right: number; wrong: number; blank: number }) {
  const parts = [
    { label: 'right', n: right, color: '#059669' },
    { label: 'wrong', n: wrong, color: '#dc2626' },
    { label: 'blank', n: blank, color: '#cbd0e0' },
  ]
  const all = right + wrong + blank
  return (
    <div>
      <div className="flex h-2 gap-px overflow-hidden rounded-full bg-[#EEF0F8]" aria-hidden>
        {parts.map((p) => (
          <span key={p.label} style={{ width: `${all ? (p.n / all) * 100 : 0}%`, background: p.color }} />
        ))}
      </div>
      <p className="mt-1.5 flex flex-wrap gap-x-3 text-xs font-semibold text-muted-foreground">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden />
            <b className="text-fg tabular-nums">{p.n}</b> {p.label}
          </span>
        ))}
      </p>
    </div>
  )
}
