import Link from 'next/link'
import { ArrowRight, CalendarDays, FileText, MapPin, Play, Shuffle, Target, Trophy } from 'lucide-react'
import { ChartLineUp, Exam, Files } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { Board, Figure } from '@/components/app-shell/module-ui'
import { Countdown, EmptyState, HeroChip, MiniBars, ScorePill, SideBlock } from '@/components/app-shell/detail-ui'
import { LocalTime } from '@/components/local-time'
import { StickerIcon } from '@/components/sticker-icon'
import { EXAM_HEX, ExamHead, Panel } from '@/components/exam-papers/look'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { getExamPage } from '@/modules/exam-papers/application/use-cases'
import { examKeyOf, MIXED_QUIZ_SIZE } from '@/modules/exam-papers/domain/exam-papers'
import { updatesRepository } from '@/modules/updates/infrastructure/prisma-updates-repository'
import { daysUntil } from '@/modules/updates/domain/updates'
import { dateInIst } from '@/modules/tasks/domain/task'

const fmtDate = (ymd: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ymd}T00:00:00Z`))

/** One exam's previous year papers: read each paper, take its quiz, or a mix from all years. */
export default async function ExamPapersPage({ params }: { params: Promise<{ key: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'exam-paper:view')) return <NotInYourRole what="previous year papers" />
  const { key: raw } = await params
  const key = decodeURIComponent(raw)
  const today = dateInIst(new Date())
  const dated = (await updatesRepository.listExamDates(today)).find((d) => examKeyOf(d.title) === key) ?? null
  const page = await getExamPage(examPaperRepository, key, { canManage: false, appUserId: session.user?.id ?? null }, dated?.title ?? null)
  const href = `/exams/${encodeURIComponent(key)}`
  const days = dated ? daysUntil(today, dated.examOn) : null

  const questions = page.papers.reduce((n, p) => n + p.questionCount, 0)
  const tried = page.papers.filter((p) => p.tries > 0).length
  const bests = page.papers.flatMap((p) => (p.best !== null ? [p.best] : []))
  const best = bests.length ? Math.max(...bests) : null
  const trend = [...page.attempts].reverse()
  const avg = trend.length ? Math.round(trend.reduce((n, a) => n + a.pct, 0) / trend.length) : null
  const nextUp = page.papers.find((p) => p.questionCount > 0 && p.tries === 0)

  const side = (
    <>
      <SideBlock title="Your record">
        <div className="grid grid-cols-3 gap-1.5">
          <Figure value={`${tried}/${page.papers.length}`} label="Papers tried" tone="coral" />
          <Figure value={best !== null ? `${best}%` : '—'} label="Best" tone="green" />
          <Figure value={avg !== null ? `${avg}%` : '—'} label="Average" tone="slate" />
        </div>
      </SideBlock>
      {trend.length > 1 && (
        <SideBlock title="Last tries" right={`${trend.length}`}>
          <MiniBars hex={EXAM_HEX} values={trend.map((a) => a.pct)} labels={trend.map((a) => `${a.pct}`)} highlight={trend.length - 1} ariaLabel="Your scores on your last tries, oldest first" />
        </SideBlock>
      )}
      {nextUp && (
        <Link href={`${href}/papers/${nextUp.id}`} className="group flex items-center gap-3 rounded-2xl bg-[#FDECEA] p-3 transition hover:bg-[#fbe0dc]">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#c2412d] shadow-sm">
            <Target className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-[#c2412d] uppercase">Try next</span>
            <span className="block truncate text-sm font-extrabold">
              {nextUp.year} · {nextUp.title}
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 transition group-hover:translate-x-0.5" aria-hidden />
        </Link>
      )}
    </>
  )

  return (
    <div>
      <ExamHead
        back="/exams"
        backLabel="All exams"
        kicker="Previous year papers"
        title={page.name}
        right={dated && days !== null ? <Countdown days={days} hex={EXAM_HEX} label={`Exam on ${fmtDate(dated.examOn)}`} /> : undefined}
        chips={
          <>
            <HeroChip icon={FileText}>
              {page.papers.length} {page.papers.length === 1 ? 'paper' : 'papers'}
            </HeroChip>
            {questions > 0 && <HeroChip icon={Target}>{questions} questions to practise</HeroChip>}
            {dated && <HeroChip icon={CalendarDays}>{fmtDate(dated.examOn)}</HeroChip>}
            {dated?.place && <HeroChip icon={MapPin}>{dated.place}</HeroChip>}
          </>
        }
      />
      <AgentNotes place="exam" id={key} label={page.name} kindLabel="Exam" permission="exam-paper:view" />

      <Board side={page.papers.length ? side : undefined}>
        {page.mixedAvailable > 0 && (
          <Link href={`${href}/mixed`} className="group relative flex items-center gap-3.5 overflow-hidden rounded-2xl bg-[#14153b] p-4 text-white shadow-[0_14px_30px_-18px_rgba(20,21,59,.9)] transition hover:bg-[#1f2a78] sm:p-5">
            <span className="pointer-events-none absolute -top-10 -right-6 size-36 rounded-full border-[14px] border-[#f2b705]/15" aria-hidden />
            <span className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#f2b705] text-[#14153b] transition group-hover:rotate-12">
              <Shuffle className="size-6" aria-hidden />
            </span>
            <span className="relative min-w-0 flex-1">
              <span className="block text-base font-extrabold">Mixed from all years</span>
              <span className="block text-xs text-white/65">{Math.min(MIXED_QUIZ_SIZE, page.mixedAvailable)} random questions, a new set every time</span>
            </span>
            <span className="relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-bold text-[#14153b]">
              <Play className="size-4" aria-hidden /> Start
            </span>
          </Link>
        )}

        <Panel title="Papers by year" icon={Files} right={page.papers.length || undefined}>
          {page.papers.length === 0 ? (
            <EmptyState art={<StickerIcon icon={Exam} tone="gold" className="size-12" />} title={`No papers for ${page.name} yet`} sub="Your teachers will add them here." />
          ) : (
            <ul className="space-y-2.5">
              {page.papers.map((p) => {
                const paperHref = `${href}/papers/${p.id}`
                return (
                  <li key={p.id} className="flex flex-col gap-3 rounded-2xl p-3 ring-1 ring-[#EEF0F5] transition hover:ring-[#c2412d]/30 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <span className="relative flex h-14 w-16 shrink-0 flex-col items-center justify-center overflow-hidden rounded-2xl bg-linear-to-br from-[#fff6dc] to-[#fde3d6] ring-1 ring-[#f2b705]/40">
                        <span className="text-[9px] font-extrabold tracking-widest text-[#c2412d] uppercase">Year</span>
                        <span className="serif text-[20px] leading-none font-bold text-[#14153b]">{p.year}</span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold">{p.title}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {p.questionCount} questions{p.hasFile ? ' · PDF' : ''}
                          {p.source ? ` · ${p.source}` : ''}
                        </p>
                        {p.best !== null ? (
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className="h-1.5 max-w-40 flex-1 overflow-hidden rounded-full bg-[#EEF0F5]">
                              <span className={cn('block h-full rounded-full', p.best >= 60 ? 'bg-emerald-500' : p.best >= 35 ? 'bg-[#e9a514]' : 'bg-red-500')} style={{ width: `${p.best}%` }} />
                            </span>
                            <span className="text-[11px] font-bold text-muted-foreground">
                              Best {p.best}% · {p.tries} {p.tries === 1 ? 'try' : 'tries'}
                            </span>
                          </div>
                        ) : (
                          p.questionCount > 0 && <span className="mt-1.5 inline-block rounded-full bg-[#FDECEA] px-2 py-0.5 text-[11px] font-bold text-[#c2412d]">Not tried yet</span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                      {p.hasFile ? (
                        <a href={`/api/exam-papers/${p.id}/file`} target="_blank" rel="noopener" className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#EEF0F8] px-4 text-sm font-semibold hover:bg-[#E3E6F2]">
                          <FileText className="size-4" aria-hidden /> Paper
                        </a>
                      ) : (
                        <span className="hidden sm:block" />
                      )}
                      {p.questionCount > 0 && (
                        <Link href={paperHref} className={cn('inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#14153b] px-4 text-sm font-bold text-white transition hover:bg-[#1f2a78]', !p.hasFile && 'col-span-2')}>
                          <Play className="size-4" aria-hidden /> {p.tries ? 'Again' : 'Quiz'}
                        </Link>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        {page.attempts.length > 0 && (
          <Panel title="Your scores" icon={ChartLineUp} tone="green" right={best !== null ? <span className="inline-flex items-center gap-1"><Trophy className="size-3.5 text-[#e9a514]" aria-hidden /> {best}%</span> : undefined}>
            <ul className="divide-y divide-[#EEF0F5]">
              {page.attempts.map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <ScorePill pct={a.pct} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{a.label}</span>
                    <span className="block text-xs text-muted-foreground">
                      {a.correct}/{a.total} right · <LocalTime value={a.at} mode="day" />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </Board>
    </div>
  )
}
