import Link from 'next/link'
import { FileText, Play, Shuffle } from 'lucide-react'
import { ChartLineUp, Exam, Files } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { LocalTime } from '@/components/local-time'
import { StickerIcon } from '@/components/sticker-icon'
import { Chip, ExamHead, Panel } from '@/components/exam-papers/look'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { getExamPage } from '@/modules/exam-papers/application/use-cases'
import { examKeyOf, MIXED_QUIZ_SIZE } from '@/modules/exam-papers/domain/exam-papers'
import { updatesRepository } from '@/modules/updates/infrastructure/prisma-updates-repository'
import { daysUntil } from '@/modules/updates/domain/updates'
import { dateInIst } from '@/modules/tasks/domain/task'

const fmtDate = (ymd: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${ymd}T00:00:00Z`))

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

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <ExamHead back="/exams" backLabel="All exams" kicker="Previous year papers" title={page.name}>
        <div className="flex flex-wrap gap-1.5">
          <Chip>
            {page.papers.length} {page.papers.length === 1 ? 'paper' : 'papers'}
          </Chip>
          {dated && days !== null && (
            <Chip>
              Exam {fmtDate(dated.examOn)}
              {dated.place ? ` · ${dated.place}` : ''} · {days === 0 ? 'today' : `${days} ${days === 1 ? 'day' : 'days'} left`}
            </Chip>
          )}
        </div>
      </ExamHead>
      <AgentNotes place="exam" id={key} label={page.name} kindLabel="Exam" permission="exam-paper:view" />

      {page.mixedAvailable > 0 && (
        <Link href={`${href}/mixed`} className="group flex items-center gap-3.5 rounded-[22px] bg-[#14153b] p-4 text-white transition hover:bg-[#1f2a78] sm:p-5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#f2b705] text-[#14153b]">
            <Shuffle className="size-6" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-extrabold">Mixed from all years</span>
            <span className="block text-xs text-white/65">{Math.min(MIXED_QUIZ_SIZE, page.mixedAvailable)} random questions from every paper</span>
          </span>
          <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-bold text-[#14153b]">
            <Play className="size-4" aria-hidden /> Start
          </span>
        </Link>
      )}

      <Panel title="Papers by year" icon={Files}>
        {page.papers.length === 0 ? (
          <div className="py-4 text-center">
            <StickerIcon icon={Exam} tone="gold" className="mx-auto size-12" />
            <p className="mt-3 font-bold">No papers for {page.name} yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Your teachers will add them here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-[#ece6d6]">
            {page.papers.map((p) => {
              const paperHref = `${href}/papers/${p.id}`
              return (
                <li key={p.id} className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    <span className="flex h-14 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#fff6dc] ring-1 ring-[#f2b705]/40">
                      <span className="serif text-[22px] leading-none font-bold text-[#14153b]">{p.year}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{p.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {p.questionCount} questions{p.hasFile ? ' · PDF' : ''}
                        {p.source ? ` · Source: ${p.source}` : ''}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {p.best !== null && (
                          <Chip>
                            Best {p.best}% · {p.tries} {p.tries === 1 ? 'try' : 'tries'}
                          </Chip>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                    {p.hasFile ? (
                      <a href={`/api/exam-papers/${p.id}/file`} target="_blank" rel="noopener" className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-border bg-white px-4 text-sm font-semibold hover:bg-muted">
                        <FileText className="size-4" aria-hidden /> Paper
                      </a>
                    ) : (
                      <span className="hidden sm:block" />
                    )}
                    {p.questionCount > 0 && (
                      <Link href={paperHref} className={cn('inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-bold', 'bg-[#14153b] text-white', !p.hasFile && 'col-span-2')}>
                        <Play className="size-4" aria-hidden /> Quiz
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
        <Panel title="Your scores" icon={ChartLineUp} tone="green">
          <ul className="divide-y divide-[#ece6d6]">
            {page.attempts.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className={cn('flex h-9 w-14 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold', a.pct >= 60 ? 'bg-emerald-100 text-emerald-800' : a.pct >= 35 ? 'bg-[#f2b705]/30 text-[#6b4f00]' : 'bg-red-100 text-red-800')}>{a.pct}%</span>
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

    </div>
  )
}
