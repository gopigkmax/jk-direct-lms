import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, BookOpenCheck, ClipboardList, Library, Settings2, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { ExamBank } from '@/components/smart-topics/exam-bank'
import { BankDesk, DayBankPanel } from '@/components/smart-topics/bank-desk'
import { summarizeBank } from '@/modules/mentorship/domain/question-split'
import { DayPicker, type DayReadiness } from '@/components/smart-topics/day-picker'
import { NotesDesk } from '@/components/smart-topics/notes-desk'
import { MalayalamBacklog } from '@/components/smart-topics/malayalam-backlog'
import { EnrolForm, PublishToggle } from '@/components/smart-topics/manage-forms'
import { ProgrammeSettings } from '@/components/smart-topics/programme-settings'
import { StudentTracker } from '@/components/smart-topics/student-tracker'
import { accessUserRepository } from '@/modules/access/infrastructure/prisma-access-user-repository'
import { listUsers } from '@/modules/access/application/use-cases'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getBankOverview, listStudentTracks } from '@/modules/mentorship/application/use-cases'
import { daysWithoutMalayalam, isApproved } from '@/modules/mentorship/domain/bilingual'
import { PROGRAMME_DAYS, todayInAppZone } from '@/modules/mentorship/domain/schedule'

const TABS = [
  { key: 'notes', label: 'Notes', icon: BookOpenCheck },
  { key: 'bank', label: 'Questions', icon: Library },
  { key: 'exams', label: 'Exams', icon: ClipboardList },
  { key: 'students', label: 'Students', icon: Users },
  { key: 'settings', label: 'Settings', icon: Settings2 },
] as const
type Tab = (typeof TABS)[number]['key']


/**
 * Configure a programme: a navy header with five tabs (Questions is the per-topic question bank and its split). Notes is a day-by-day desk: pick any of the 90 days
 * (ahead of time), add as many notes files as its topic needs, let the AI read them all, and look over the
 * key facts and multiple-choice questions it drafts.
 */
export default async function ConfigurePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; day?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'smart-topic:manage')) return <NotInYourRole what="configuring Smart Topics" />
  const { id } = await params
  const { tab: rawTab, day: rawDay } = await searchParams
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : 'notes'
  const programme = await programmeRepository.findProgramme(id)
  if (!programme) notFound()
  const today = todayInAppZone()

  let content: React.ReactNode
  if (tab === 'notes') {
    const [days, fileCounts, quiz] = await Promise.all([programmeRepository.listDays(id), programmeRepository.teacherFileCounts(id), programmeRepository.listQuizQuestions(id)])
    const byDay = new Map(days.map((d) => [d.dayNumber, d]))
    const status: Record<number, DayReadiness> = {}
    for (let n = 1; n <= PROGRAMME_DAYS; n++) {
      const d = byDay.get(n)
      const hasContent = !!d && (d.keyFacts.length > 0 || !!d.aiGeneratedAt)
      status[n] = hasContent && d.savedAt ? 'ready' : hasContent ? 'draft' : fileCounts[n] ? 'notes' : 'empty'
    }
    const counts = { ready: 0, draft: 0, notes: 0, empty: 0 }
    for (const s of Object.values(status)) counts[s] += 1
    const asked = Number(rawDay)
    const firstOpen = Array.from({ length: PROGRAMME_DAYS }, (_, i) => i + 1).find((n) => status[n] !== 'ready') ?? 1
    const selected = Number.isInteger(asked) && asked >= 1 && asked <= PROGRAMME_DAYS ? asked : firstOpen
    const day = byDay.get(selected) ?? null
    const [files, questions] = day ? await Promise.all([programmeRepository.listFiles(day.id), programmeRepository.listDayQuestions(day.id)]) : [[], []]
    const bankSummary = summarizeBank(await programmeRepository.listBank(id))[selected - 1]
    const base = `/smart-topics/${id}/configure?tab=notes`

    content = (
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
        <aside className="min-w-0 rounded-3xl bg-surface p-4 shadow-soft lg:sticky lg:top-[calc(var(--view-as-h,0px)+var(--bar-h)+1rem)]">
          <div className="mb-3 grid grid-cols-4 gap-1.5 text-center">
            {[
              { n: counts.ready, label: 'Saved', tone: 'bg-[#5B6BC0] text-white' },
              { n: counts.draft, label: 'To save', tone: 'bg-[#f2b705]/25 text-[#14153b]' },
              { n: counts.notes, label: 'To read', tone: 'bg-[#DDE2F6] text-[#3c4a9e]' },
              { n: counts.empty, label: 'Empty', tone: 'bg-[#F7F8FB] text-[#5f6178]' },
            ].map((c) => (
              <div key={c.label} className={cn('rounded-xl px-1 py-2', c.tone)}>
                <p className="st-num text-lg leading-none font-semibold">{c.n}</p>
                <p className="mt-1 text-[11px] font-bold">{c.label}</p>
              </div>
            ))}
          </div>
          <DayPicker base={base} selected={selected} status={status} />
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#5f6178]">
            <span className="inline-flex items-center gap-1.5">
              <i className="h-[3px] w-3 rounded-full bg-[#14153b]/30" /> Exam
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="h-[3px] w-3 rounded-full bg-[#f2b705]" /> Mega exam
            </span>
          </p>
        </aside>

        <div className="min-w-0 space-y-5">
        <MalayalamBacklog programmeId={id} days={daysWithoutMalayalam(quiz)} />
        <NotesDesk
          key={selected}
          programmeId={id}
          dayNumber={selected}
          title={day?.title ?? null}
          titleMl={day?.titleMl ?? null}
          files={files.filter((f) => f.appUserId === null).map((f) => ({ id: f.id, filename: f.filename, pageCount: f.pageCount, bytes: f.bytes, contentType: f.contentType, language: f.language }))}
          keyFacts={day?.keyFacts ?? []}
          questions={questions.filter((q) => q.answer === null).map((q) => ({ text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation, textMl: q.textMl ?? null, optionsMl: q.options.map((_, i) => q.optionsMl?.[i] ?? ''), explanationMl: q.explanationMl ?? null, mlNote: q.mlNote ?? null, mlApproved: isApproved(q) }))}
          oldBlankCount={questions.filter((q) => q.answer !== null).length}
          aiReadAt={day?.aiGeneratedAt?.toISOString() ?? null}
          savedAt={day?.savedAt?.toISOString() ?? null}
          version={`${day?.updatedAt?.getTime() ?? 0}-${day?.aiGeneratedAt?.getTime() ?? 0}-${day?.savedAt?.getTime() ?? 0}-${questions.length}-${questions.filter((q) => q.textMl).length}-${questions.filter(isApproved).length}`}
          base={base}
        />
        <DayBankPanel key={`bank-${selected}`} programmeId={id} topic={bankSummary} />
        </div>
      </div>
    )
  } else if (tab === 'bank') {
    const [overview, noteDays] = await Promise.all([getBankOverview(programmeRepository, id), programmeRepository.daysToCollect(id)])
    content = <BankDesk programmeId={id} overview={overview} noteDays={noteDays} />
  } else if (tab === 'exams') {
    content = <ExamBank programmeId={id} exams={await programmeRepository.listExams(id)} />
  } else if (tab === 'students') {
    const [tracks, people] = await Promise.all([listStudentTracks(programmeRepository, id, today), listUsers(accessUserRepository)])
    const enrolled = new Set((await programmeRepository.listEnrolments(id)).map((e) => e.person?.email.toLowerCase()))
    const pickable = people.filter((u) => u.status === 'active' && !enrolled.has(u.email.toLowerCase())).map((u) => ({ email: u.email, name: u.name }))
    content = (
      <div className="space-y-6">
        <div className="sticker tape p-5">
          <EnrolForm programmeId={id} people={pickable} />
        </div>
        <StudentTracker programmeId={id} tracks={tracks} />
      </div>
    )
  } else {
    const [days, students] = await Promise.all([programmeRepository.listDays(id), programmeRepository.listEnrolments(id)])
    content = (
      <ProgrammeSettings
        programmeId={id}
        initial={{ title: programme.title, targetExam: programme.targetExam ?? '', description: programme.description ?? '' }}
        counts={{ students: students.length, days: days.length }}
      />
    )
  }

  return (
    <div className={cn('mx-auto space-y-5', tab === 'notes' ? 'max-w-6xl' : 'max-w-3xl')}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Link href="/settings" aria-label="Back to Settings" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-fg-2 shadow-soft hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-fg-2">Smart Topic</p>
          <h1 className="truncate text-xl leading-tight font-semibold tracking-[-0.01em] sm:text-2xl">{programme.title}</h1>
        </div>
        <span className={cn('rounded-full px-3 py-1 text-xs font-bold', programme.published ? 'bg-[#f2b705] text-[#14153b]' : 'bg-lilac text-fg-2')}>{programme.published ? 'Live' : 'Draft'}</span>
        <PublishToggle programmeId={id} published={programme.published} />
      </header>

      {/* The five sections are the main way around this screen, so they are big, labelled tiles, not small pills. */}
      <nav className="grid grid-cols-5 gap-1.5 rounded-3xl bg-surface p-1.5 shadow-soft" aria-label="Configure sections">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/smart-topics/${id}/configure?tab=${t.key}`}
            aria-current={t.key === tab ? 'page' : undefined}
            className={cn(
              'flex h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-[12px] font-bold transition-colors sm:h-14 sm:flex-row sm:gap-2 sm:text-[15px]',
              t.key === tab ? 'bg-night text-on-night' : 'text-fg hover:bg-lilac',
            )}
          >
            <t.icon className="size-5" aria-hidden /> {t.label}
          </Link>
        ))}
      </nav>

      {content}
    </div>
  )
}
