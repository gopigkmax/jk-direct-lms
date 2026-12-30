/**
 * What makes two answer options "the same": case, spacing, punctuation and hyphens between words do not count,
 * but maths does. "+2 D" and "-2 D", "1/v + 1/u" and "1/v - 1/u", "1.5" and "15" are different answers. Pure.
 */
export function optionKey(option: string): string {
  return option
    .toLowerCase()
    .replace(/[‐-―−]/g, '-')
    .replace(/(?<=\p{L}{2,}\s*)-(?=\s*\p{L}{2,})/gu, '') // "far-sighted" = "far sighted", but "x - y" stays
    .replace(/(?<=\d),(?=\d{2,3}(?!\d))/g, '') // "1,000" = "1000"
    .replace(/(?<!\d)\.(?!\d)|(?<=\d)\.(?!\d)/g, '') // a full stop, not a decimal point
    .replace(/[^\p{L}\p{M}\p{N}+\-×÷*/=<>≤≥≠±%^√°.]+/gu, '')
}
