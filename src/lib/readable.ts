/** Text that can be read on a solid colour picked in code (a subject's or a task's own colour): white, or navy on gold. */
export function onColour(hex: string): '#ffffff' | '#14153b' {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.34 ? '#14153b' : '#ffffff'
}

/** That colour used as text on a pale wash of itself: pulled towards the page's own text colour, so it reads in light and dark. */
export const inkOf = (hex: string) => `color-mix(in srgb, ${hex} 55%, var(--color-foreground))`
