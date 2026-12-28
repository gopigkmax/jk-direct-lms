'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronRight, Loader2 } from 'lucide-react'
import { Err, box, call, iconBtn, moved, plural, soft } from '@/components/advanced-topics/shared'
import { cn } from '@/lib/utils'

export interface StaffTopic {
  id: string
  title: string
  asked: number
  minutes: number
  done: number
}

/** The director's topics: tap one to set it up; "Arrange" changes the order students see. */
export function TopicList({ topics }: { topics: StaffTopic[] }) {
  const [order, setOrder] = useState<string[] | null>(null)
  const [arranging, setArranging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const byId = new Map(topics.map((t) => [t.id, t]))
  // A topic uploaded since the last move is not in `order`, so it goes at the end.
  const list = order ? [...order.flatMap((id) => byId.get(id) ?? []), ...topics.filter((t) => !order.includes(t.id))] : topics

  async function move(i: number, by: -1 | 1) {
    const next = moved(list.map((t) => t.id), i, by)
    setOrder(next)
    setBusy(true)
    setError(null)
    try {
      await call('/api/advanced-topics/topics/order', 'PUT', { ids: next })
      router.refresh()
    } catch (e) {
      setOrder(null)
      setError(e instanceof Error ? e.message : 'Could not change the order')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3 px-1">
        <h2 className="text-lg font-extrabold">{plural(topics.length, 'topic')}</h2>
        {topics.length > 1 && (
          <button type="button" onClick={() => setArranging((a) => !a)} className={cn(soft, 'h-10 bg-surface shadow-soft')}>
            {arranging ? <Check className="size-4" aria-hidden /> : <ArrowUpDown className="size-4" aria-hidden />}
            {arranging ? 'Done' : 'Arrange'}
            {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
          </button>
        )}
      </div>
      <Err error={error} />
      <ol className="space-y-2">
        {list.map((t, i) => {
          const body = (
            <>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#1e3a8a] text-base font-extrabold text-white">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-base leading-snug font-extrabold [overflow-wrap:anywhere]">{t.title}</span>
                <span className="mt-0.5 block text-xs font-semibold text-muted-foreground">
                  {plural(t.asked, 'question')} · {t.minutes} min · {plural(t.done, 'student')} done
                </span>
              </span>
            </>
          )
          return (
            <li key={t.id}>
              {arranging ? (
                <div className={cn(box, 'flex items-center gap-3 p-3 sm:p-3')}>
                  {body}
                  <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} className={iconBtn} aria-label={`Move ${t.title} up`}>
                    <ArrowUp className="size-5" aria-hidden />
                  </button>
                  <button type="button" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} className={iconBtn} aria-label={`Move ${t.title} down`}>
                    <ArrowDown className="size-5" aria-hidden />
                  </button>
                </div>
              ) : (
                <Link href={`/advanced-topics/${t.id}`} className={cn(box, 'flex items-center gap-3 p-3 transition hover:brightness-[0.98] sm:p-3')}>
                  {body}
                  <span className="hidden text-sm font-bold text-[#1b3380] sm:inline">Open</span>
                  <ChevronRight className="size-5 shrink-0 text-[#1b3380]" aria-hidden />
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
