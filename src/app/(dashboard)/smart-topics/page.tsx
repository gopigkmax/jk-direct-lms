import Link from 'next/link'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { CreateProgrammeForm } from '@/components/smart-topics/manage-forms'
import { HomeBoard } from '@/components/smart-topics/home-board'
import { WelcomeTour } from '@/components/smart-topics/welcome-tour'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getDirectorJourney, getJourney, getRevision, listProgrammes, listStudentAnalyses } from '@/modules/mentorship/application/use-cases'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'
import { nextSetupTask } from '@/modules/mentorship/domain/setup'

/**
 * Smart Topics home. Students and directors get the SAME game board. A director also gets
 * a switcher for their programmes and a way to add a new one (configuring a session and its notes is in Settings).
 * Students only see their own programme.
 */
export default async function SmartTopicsPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'smart-topic:view')) return <NotInYourRole what="Smart Topics" />
  const canManage = sessionCan(session, 'smart-topic:manage')
  const today = todayInAppZone()
  const notes = <AgentNotes place="smart-topics" label="Smart Topics" permission="smart-topic:view" />

  if (canManage) {
    const { p } = await searchParams
    const programmes = await listProgrammes(programmeRepository, { canManage: true })
    const selected = programmes.find((x) => x.id === p) ?? programmes[0] ?? null
    const [journey, studentAnalyses, setup] = selected
      ? await Promise.all([
          getDirectorJourney(programmeRepository, selected.id, session.user?.id ?? 'director', today),
          listStudentAnalyses(programmeRepository, selected.id, today),
          Promise.all([programmeRepository.listDays(selected.id), programmeRepository.listExams(selected.id)]).then(([days, exams]) => nextSetupTask(days, exams)),
        ])
      : [null, [], undefined]

    return (
      <div className="space-y-3">
        {notes}
        <div className="flex flex-wrap items-center gap-2">
          {programmes.map((x) => (
            <Link
              key={x.id}
              href={`/smart-topics?p=${x.id}`}
              aria-current={x.id === selected?.id ? 'page' : undefined}
              className={cn('rounded-full px-4 py-2 text-sm font-bold transition-colors', x.id === selected?.id ? 'bg-[var(--pc-deep)] text-white' : 'bg-surface text-fg-2 shadow-soft hover:text-foreground')}
            >
              {x.title}
              {!x.published && <span className="ml-2 text-xs font-medium opacity-70">draft</span>}
            </Link>
          ))}
          <details className="group relative">
            <summary className="flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-full border border-dashed border-border px-4 text-sm font-bold text-muted-foreground hover:bg-muted [&::-webkit-details-marker]:hidden">
              <Plus className="size-4" aria-hidden /> New programme
            </summary>
            <div className="absolute top-12 left-0 z-20 w-80 max-w-[85vw]">
              <CreateProgrammeForm />
            </div>
          </details>
        </div>

        {selected && journey ? (
          // Setting the session up (configure, notes) lives in Settings; this is the same board students see.
          <HomeBoard journey={journey} studentAnalyses={studentAnalyses} setup={setup} />
        ) : (
          <div className="sticker mx-auto max-w-md p-8 text-center">
            
            <h2 className="mt-3 text-xl font-bold tracking-tight">Start your first session</h2>
            <p className="mt-1 text-sm text-muted-foreground">Use New programme above, then upload the handwritten notes inside it.</p>
          </div>
        )}
      </div>
    )
  }

  const journey = session.user ? await getJourney(programmeRepository, session.user.id, today) : null
  if (journey && session.user) {
    const revision = await getRevision(programmeRepository, session.user.id)
    const todayNumber = journey.today?.dayNumber ?? null
    const start =
      todayNumber && !journey.doneToday
        ? { href: `${journey.links.dayBase}/${todayNumber}`, label: todayNumber === 1 ? 'Start Day 1' : `Start day ${todayNumber}` }
        : { href: '/smart-topics', label: 'Got it' }
    return (
      <div>
        {notes}
        {/* Only on the first day: later days, even on a new phone, go straight to the board. */}
        {journey.currentDay <= 1 && <WelcomeTour personId={session.user.id} startHref={start.href} startLabel={start.label} />}
        <HomeBoard journey={journey} revision={revision} />
      </div>
    )
  }
  return (
    <div>
      {notes}
      <h1 className="st-display mb-6 text-3xl leading-tight sm:text-4xl">Smart Topics</h1>
      <div className="sticker mx-auto max-w-md p-8 text-center">
        
        <h2 className="mt-3 text-xl font-bold tracking-tight">Your 90 days start soon</h2>
        <p className="mt-1 text-sm text-muted-foreground">Your coordinator will add you to a programme.</p>
      </div>
    </div>
  )
}
