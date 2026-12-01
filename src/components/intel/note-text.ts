/**
 * A note's body is Markdown (bold, lists, small tables, links to the app's own pages).
 * The card draws it in full; the strip and the compact card show a plain one-line preview,
 * which this makes. PURE.
 */

/** Only links to the app's own pages are followed; anything else shows as plain text. */
export function isAppPath(href: string | undefined | null): href is string {
  return typeof href === 'string' && /^\/(?!\/)/.test(href)
}

/** The body as plain text for a short preview: no table rows, no Markdown marks. */
export function notePreview(body: string | null | undefined): string {
  if (!body) return ''
  return body
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('|') && !/^[-:| ]+$/.test(l))
    .map((l) =>
      l
        .replace(/^#{1,6}\s+/, '')
        .replace(/^>\s?/, '')
        .replace(/^([-*+]|\d+[.)])\s+/, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/(\*\*|__)(.+?)\1/g, '$2')
        .replace(/(^|[^*\w])[*_]([^*_\n]+)[*_](?=[^*\w]|$)/g, '$1$2')
        .replace(/`([^`]+)`/g, '$1'),
    )
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}
