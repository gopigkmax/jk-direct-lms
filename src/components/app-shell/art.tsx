/*
 * The Pastel look's own drawings (no outside artwork, so nothing to license): the stack of books on the
 * Smart Topics cards, and the faint scenes behind the live news boxes.
 */

/** A stack of four books with two sparkles. */
export function Books({ className }: { className?: string }) {
  const stack: [number, number, number, string][] = [
    [30, 148, 196, '#5B6BC0'],
    [48, 112, 170, '#14153b'],
    [26, 76, 184, '#f2b705'],
    [56, 40, 148, '#8f9be0'],
  ]
  return (
    <svg aria-hidden viewBox="0 0 260 200" className={className}>
      <ellipse cx="130" cy="188" rx="112" ry="10" fill="rgba(31,34,48,0.1)" />
      {stack.map(([x, y, w, c]) => (
        <g key={y}>
          <rect x={x} y={y} width={w} height="34" rx="10" fill={c} />
          <rect x={x + 20} y={y + 7} width={w - 24} height="20" rx="4" fill="#fff" />
          <path d={`M${x + 24} ${y + 14}h${w - 34}M${x + 24} ${y + 20}h${w - 34}`} stroke="#d9dbe9" strokeWidth="2" />
        </g>
      ))}
      <path d="M214 12l5 13 13 5-13 5-5 13-5-13-13-5 13-5z" fill="#fff" />
      <path d="M28 30l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#fff" />
    </svg>
  )
}

/** A newspaper and a globe, drawn in one ink: the backdrop of the current affairs box. */
export function NewsScene({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 320 240" className={className} fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <g transform="rotate(-8 110 140)">
        <rect x="30" y="70" width="160" height="140" rx="12" />
        <path d="M50 98h120M50 124h52M50 144h52M50 164h52M50 184h52" />
        <rect x="116" y="120" width="54" height="66" rx="6" />
      </g>
      <circle cx="228" cy="86" r="66" />
      <ellipse cx="228" cy="86" rx="28" ry="66" />
      <path d="M164 86h128M174 52h108M174 120h108" />
    </svg>
  )
}
