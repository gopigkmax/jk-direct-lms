/** `2026-11-24` → "Tue, 24 Nov". Plain dates have no time zone, so format them as UTC. */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}
