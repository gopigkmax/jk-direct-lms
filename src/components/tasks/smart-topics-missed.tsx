import Link from 'next/link'
import { CalendarX } from 'lucide-react'
import type { MissedSummary } from '@/modules/mentorship/application/use-cases'

/**
 * The Tasks page's Smart Topics line: how many days have been missed (their date passed and the quick
 * check was never passed), and which ones. A student taps a day to catch up; staff just see the list.
 */
export function SmartTopicsMissed({ summary, who, linkDays }: { summary: MissedSummary; who: 'me' | 'student'; linkDays: boolean }) {
  const n = summary.missed.length
  return (
    <div>
      <p className="mb-2 flex items-center gap-1.5 text-base font-semibold">
        <CalendarX className="size-4 text-[#b3263a]" aria-hidden /> Smart Topics
      </p>
      <div className="rounded-xl bg-[#FDECEE] px-3 py-2.5 text-[#b3263a]">
        <b className="block text-xl leading-tight font-semibold tabular-nums">{n}</b>
        <span className="text-[11.5px] font-bold opacity-80">
          {n === 1 ? 'day missed' : 'days missed'} · {summary.currentDay < 1 ? 'not started yet' : `day ${Math.min(summary.currentDay, 90)} of 90`}
        </span>
      </div>
      {n === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">{who === 'me' ? 'Every day so far is saved.' : 'No days missed.'}</p>
      ) : (
        <>
        {/* A student's phone gets one way in, not a list that scrolls inside the page. */}
        {linkDays && (
          <Link href={`/smart-topics/day/${summary.missed[0].dayNumber}`} className="mt-2 flex h-10 items-center justify-center rounded-full bg-night text-[13px] font-bold text-on-night sm:hidden">
            Catch up from day {summary.missed[0].dayNumber}
          </Link>
        )}
        <ul className={linkDays ? 'mt-2 max-h-56 space-y-1 overflow-y-auto pr-1 max-sm:hidden' : 'mt-2 max-h-56 space-y-1 overflow-y-auto pr-1'}>
          {summary.missed.map((d) => {
            const body = (
              <>
                <span className="w-14 shrink-0 text-xs font-semibold tabular-nums text-[#b3263a]">Day {d.dayNumber}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{d.title ?? 'Topic'}</span>
              </>
            )
            return (
              <li key={d.dayNumber}>
                {linkDays ? (
                  <Link href={`/smart-topics/day/${d.dayNumber}`} className="flex min-h-9 items-center gap-2 rounded-lg px-1.5 transition hover:bg-[#F7F8FC]">
                    {body}
                  </Link>
                ) : (
                  <span className="flex min-h-9 items-center gap-2 px-1.5">{body}</span>
                )}
              </li>
            )
          })}
        </ul>
        </>
      )}
    </div>
  )
}
