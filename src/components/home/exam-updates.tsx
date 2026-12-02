import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { CalendarCheck, Exam } from '@phosphor-icons/react/dist/ssr'
import { StickerIcon } from '@/components/sticker-icon'
import { cn } from '@/lib/utils'
import { card } from './home-blocks'

export interface NextExamView {
  title: string
  place: string | null
  note: string | null
  month: string // "DEC"
  day: string // "14"
  weekday: string // "SAT"
  daysLeft: number
}

const box = cn(card, 'relative isolate block overflow-hidden bg-[linear-gradient(135deg,#fff6dc_0%,#fdf0f0_50%,#eef2fc_100%)] p-5')

/** The call to action along the bottom: practise this exam's previous papers. */
function PracticeBar({ live }: { live: boolean }) {
  return (
    <span className={cn('mt-5 flex items-center gap-3 rounded-2xl p-3 transition', live ? 'bg-[#14153b] text-white group-hover:bg-[#1f2a78]' : 'bg-white/70 text-[#14153b] ring-1 ring-[#ebe4d2]')}>
      <StickerIcon icon={Exam} tone={live ? 'gold' : 'ink'} className="size-10" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold">Previous year papers</span>
        <span className={cn('block text-[11.5px]', live ? 'text-white/65' : 'text-muted-foreground')}>{live ? 'Read the questions, then take the quiz' : 'Coming soon'}</span>
      </span>
      {live && (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f2b705] text-[#14153b] transition group-hover:translate-x-0.5">
          <ArrowRight className="size-4" aria-hidden />
        </span>
      )}
    </span>
  )
}

/**
 * The next PSC exam, the side column's feature card: the exam, a tear-off calendar date, the
 * days-left count and bar, and a way into that exam's previous year papers. With `href` the whole
 * card opens the papers.
 */
export function NextExamCard({ exam, href }: { exam: NextExamView | null; href?: string }) {
  const body = !exam ? (
    <>
      <div className="flex items-center gap-3.5">
        <StickerIcon icon={CalendarCheck} tone="gold" className="size-12" />
        <div>
          <p className="text-[10.5px] font-extrabold tracking-[0.14em] text-[#c2412d]">NEXT EXAM</p>
          <p className="text-lg font-extrabold tracking-tight">No date yet</p>
          <p className="text-xs text-muted-foreground">The next PSC exam will show here.</p>
        </div>
      </div>
      <PracticeBar live={!!href} />
    </>
  ) : (
    <>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-extrabold tracking-[0.14em] text-[#c2412d]">NEXT EXAM</p>
          <p className="mt-1 text-xl leading-snug font-extrabold tracking-tight">{exam.title}</p>
          {exam.place && <p className="mt-0.5 text-xs font-semibold text-muted-foreground">{exam.place}</p>}
        </div>
        <div className="w-[72px] shrink-0 -rotate-3 overflow-hidden rounded-2xl bg-white text-center shadow-[0_12px_20px_-10px_rgba(20,21,59,0.4)] ring-1 ring-[#ebe4d2] transition group-hover:rotate-0">
          <p className="bg-[#e0533d] py-1 text-[10px] font-extrabold tracking-[0.12em] text-white">{exam.month}</p>
          <p className="pt-1.5 text-[30px] leading-none font-extrabold text-[#14153b]">{exam.day}</p>
          <p className="pt-0.5 pb-1.5 text-[10px] font-bold text-muted-foreground">{exam.weekday}</p>
        </div>
      </div>
      <p className="mt-4 leading-none">
        <span className="serif text-[48px] font-bold text-[#14153b]">{exam.daysLeft}</span>
        <span className="ml-2 text-sm font-bold text-muted-foreground">{exam.daysLeft === 0 ? 'today' : exam.daysLeft === 1 ? 'day left' : 'days left'}</span>
      </p>
      <Countdown daysLeft={exam.daysLeft} />
      {exam.note && <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{exam.note}</p>}
      <PracticeBar live={!!href} />
    </>
  )
  return href ? (
    <Link href={href} className={cn(box, 'group transition hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-18px_rgba(20,21,59,0.45)]')}>
      {body}
    </Link>
  ) : (
    <section className={box}>{body}</section>
  )
}

/** One segment per day of the last month, lit as the exam gets closer. */
function Countdown({ daysLeft }: { daysLeft: number }) {
  const segments = 20
  const lit = Math.max(0, Math.min(segments, segments - Math.round((Math.min(daysLeft, 30) / 30) * segments)))
  return (
    <div className="mt-3 flex gap-[3px]" aria-hidden>
      {Array.from({ length: segments }, (_, k) => (
        <i key={k} className={cn('h-2 flex-1 rounded-full', k < lit ? 'bg-[#e0533d]' : 'bg-[#14153b]/10')} />
      ))}
    </div>
  )
}
