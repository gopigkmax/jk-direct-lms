/** MetaBuilder's mark (the same one as its chat launcher): wherever the agent is involved. */
export function MetaBuilderMark({ size, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="8 18 84 76"
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
    >
      <rect x="10" y="26" width="22" height="60" rx="11" fill="#6D42D8" />
      <rect x="68" y="26" width="22" height="60" rx="11" fill="#6D42D8" />
      <rect x="38" y="30" width="24" height="24" rx="7" fill="#F48FC9" transform="rotate(45 50 42)" />
    </svg>
  )
}
