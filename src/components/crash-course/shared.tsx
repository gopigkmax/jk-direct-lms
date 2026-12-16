import { cn } from '@/lib/utils'

export const field = 'h-11 w-full min-w-0 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 text-sm font-medium text-fg outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30 disabled:opacity-60'
export const label = 'block space-y-1 text-xs font-bold text-muted-foreground'
export const btn = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold transition hover:opacity-90 disabled:opacity-50'
export const dark = cn(btn, 'bg-[#1e3a8a] text-white')
export const soft = cn(btn, 'bg-[#EEF0F8] text-fg')
export const box = 'rounded-3xl bg-surface p-4 shadow-soft sm:p-5'
export const iconBtn = 'flex size-10 shrink-0 items-center justify-center rounded-full bg-[#EEF0F8] text-fg transition hover:opacity-80 disabled:opacity-30'

export async function call(url: string, method: string, body?: unknown): Promise<unknown> {
  const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(res.status === 503 ? 'Uploads or reading are not set up yet.' : (data.error ?? 'Something went wrong'))
  return data
}

export function Err({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
      {error}
    </p>
  ) : null
}

export const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/** A list with one item moved a step up or down. */
export function moved<T>(list: T[], from: number, by: -1 | 1): T[] {
  const next = [...list]
  const to = from + by
  if (to < 0 || to >= next.length) return next
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}
