import { ArrowUpRight } from 'lucide-react'
import { CalendarCheck } from '@phosphor-icons/react/dist/ssr'
import { StickerIcon } from '@/components/sticker-icon'


import { cn } from '@/lib/utils'

export interface PscItem {
  id: string
  category: string
  title: string
  summary: string | null
  link: string | null
  age: string
}

export interface NextExamView {
  title: string
  place: string | null
  note: string | null
  month: string // "DEC"
  day: string // "14"
  weekday: string // "SAT"
  daysLeft: number
}

/**
 * The navy band under the PSC news: a tear-off calendar date, the exam, a bar of the days left
 * (one segment a day, up to a month), and the big number.
 */
function ExamBand({ exam }: { exam: NextExamView | null }) {
  if (!exam) {
    return (
      <div className="flex items-center gap-3 bg-[#14153b] px-4 py-3.5 text-white">
        <StickerIcon icon={CalendarCheck} tone="gold" className="size-9" />
        <p className="text-sm text-white/75">The next exam date will show here.</p>
      </div>
    )
  }
  const segments = 24
  const lit = Math.max(0, Math.min(segments, segments - Math.round((Math.min(exam.daysLeft, 30) / 30) * segments)))
  return (
    <div className="flex items-center gap-3.5 bg-[#14153b] bg-[radial-gradient(120%_140%_at_100%_0%,rgba(39,87,184,0.5),transparent_60%)] p-4 text-white">
      <div className="w-14 shrink-0 overflow-hidden rounded-[14px] bg-white text-center shadow-[0_6px_14px_-6px_rgba(0,0,0,0.5)]">
        <p className="bg-[#f2b705] py-[3px] text-[10px] font-extrabold tracking-[0.12em] text-[#14153b]">{exam.month}</p>
        <p className="pt-1.5 text-2xl leading-none font-extrabold text-[#14153b]">{exam.day}</p>
        <p className="pt-0.5 pb-1.5 text-[9.5px] font-bold text-muted-foreground">{exam.weekday}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-extrabold tracking-[0.14em] text-[#f2b705]">YOUR NEXT EXAM</p>
        <p className="mt-0.5 truncate text-[17px] font-extrabold tracking-tight">
          {exam.title}
          {exam.place && <span className="font-medium text-white/65"> · {exam.place}</span>}
        </p>
        <div className="mt-2 flex gap-[2px]" aria-hidden>
          {Array.from({ length: segments }, (_, k) => (
            <i key={k} className={cn('h-[5px] flex-1 rounded-[2px]', k < lit ? 'bg-[#f2b705]' : 'bg-white/[0.18]')} />
          ))}
        </div>
        {exam.note && <p className="mt-1.5 truncate text-[11px] text-white/55">{exam.note}</p>}
      </div>
      <div className="shrink-0 text-center">
        <p className="serif text-[34px] leading-[0.9] font-bold">{exam.daysLeft}</p>
        <p className="mt-1 text-[10px] font-bold text-white/65">{exam.daysLeft === 0 ? 'today' : exam.daysLeft === 1 ? 'day left' : 'days left'}</p>
      </div>
    </div>
  )
}

/**
 * Exam updates: the PSC news in Malayalam and the next exam, as one card. On a phone the news scrolls
 * up by itself in a short window; on a wide screen it is a list with a line of detail under each.
 */
export function ExamUpdates({ items, exam }: { items: PscItem[]; exam: NextExamView | null }) {
  const scrolls = items.length >= 3
  const row = (n: PscItem, key: string) => (
    <li key={key} className="flex items-start gap-2.5 py-[7px]">
      <span className="min-w-[1.9rem] pt-[3px] text-[10px] font-bold text-muted-foreground">{n.age}</span>
      <span className="ml text-[14px] leading-snug">{n.title}</span>
    </li>
  )
  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-extrabold tracking-tight sm:text-base">Exam updates</h2>
        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold tracking-[0.12em] text-[#e0533d]">
          <span className="live-dot" aria-hidden /> LIVE
        </span>
      </div>
      <div className="overflow-hidden rounded-[22px] bg-white shadow-[0_1px_3px_rgba(20,21,59,0.06)] ring-1 ring-[#ece6d6]">
        <div className="px-4 pt-3.5 pb-1.5">
          <p className="ml text-base font-bold">പി.എസ്.സി വാർത്തകൾ</p>
          {items.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">News from the PSC will appear here.</p>
          ) : (
            <>
              {/* Phones and tablets: a short window that scrolls by itself. */}
              <div className={cn('lg:hidden', scrolls && 'ticker h-[6.25rem]')} style={{ '--ticker-time': `${Math.max(12, items.length * 4)}s` } as React.CSSProperties}>
                <ul>
                  {items.map((n) => row(n, n.id))}
                  {scrolls && items.map((n) => row(n, `${n.id}-again`))}
                </ul>
              </div>
              {/* Wide screens: the articles, each with its detail. */}
              <ul className="hidden divide-y divide-[#f0ead9] lg:block">
                {items.slice(0, 6).map((n) => (
                  <li key={n.id} className="py-3">
                    <p className="flex items-center gap-2 text-[10.5px] font-extrabold tracking-wide text-[#2757b8] uppercase">
                      {n.category}
                      <span className="font-semibold text-muted-foreground normal-case">· {n.age}</span>
                    </p>
                    <p className="ml mt-1 text-[15px] leading-snug font-bold">
                      {n.link ? (
                        <a href={n.link} target="_blank" rel="noopener noreferrer" className="hover:underline">
                          {n.title}
                          <ArrowUpRight className="ml-1 inline size-3.5 text-muted-foreground" aria-hidden />
                        </a>
                      ) : (
                        n.title
                      )}
                    </p>
                    {n.summary && <p className="ml mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{n.summary}</p>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <ExamBand exam={exam} />
      </div>
    </section>
  )
}
