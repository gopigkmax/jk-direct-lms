import Link from 'next/link'
import { Plus, Settings2, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { CreateProgrammeForm } from '@/components/smart-topics/manage-forms'
import { HomeBoard } from '@/components/smart-topics/home-board'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getDirectorJourney, getJourney, getRevision, listProgrammes, listStudentAnalyses } from '@/modules/mentorship/application/use-cases'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/**
 * Smart Topics home. Students and directors get the SAME game board. A director also gets two boxes
 * beside it to configure the session (settings, notes), a switcher for their programmes, and a way to
 * add a new one. Students only see their own programme.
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
    const [journey, studentAnalyses] = selected
      ? await Promise.all([getDirectorJourney(programmeRepository, selected.id, session.user?.id ?? 'director', today), listStudentAnalyses(programmeRepository, selected.id, today)])
      : [null, []]

    return (
      <div className="space-y-6">
        {notes}
        <div className="flex flex-wrap items-center gap-2">
          {programmes.map((x) => (
            <Link
              key={x.id}
              href={`/smart-topics?p=${x.id}`}
              aria-current={x.id === selected?.id ? 'page' : undefined}
              className={cn('rounded-lg px-3.5 py-2 text-sm font-medium transition-colors', x.id === selected?.id ? 'bg-[#14153b] text-white' : 'border border-border bg-white text-muted-foreground hover:text-foreground')}
            >
              {x.title}
              {!x.published && <span className="ml-2 text-xs font-medium opacity-70">draft</span>}
            </Link>
          ))}
          <details className="group relative">
            <summary className="flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-dashed border-[#14153b]/25 px-3.5 text-sm font-medium text-muted-foreground hover:bg-muted [&::-webkit-details-marker]:hidden">
              <Plus className="size-4" aria-hidden /> New programme
            </summary>
            <div className="absolute top-12 left-0 z-20 w-80 max-w-[85vw]">
              <CreateProgrammeForm />
            </div>
          </details>
        </div>

        {selected && journey ? (
          <>
            {/* The only difference from the student's screen: boxes to configure the session. */}
            <div className="grid gap-3 sm:grid-cols-2">
              <Link href={`/smart-topics/${selected.id}/configure`} className="st-glass flex items-center gap-4 p-4 transition-colors hover:bg-muted/60">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#14153b] text-[#f2b705]">
                  <Settings2 className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block text-sm font-bold">Configure session</span>
                  <span className="block text-xs text-muted-foreground">
                    {selected.students} {selected.students === 1 ? 'student' : 'students'} · rename, exams, delete
                  </span>
                </span>
              </Link>
              <Link href={`/smart-topics/${selected.id}/configure?tab=notes`} className="st-glass flex items-center gap-4 p-4 transition-colors hover:bg-muted/60">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#14153b] text-[#f2b705]">
                  <Upload className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block text-sm font-bold">Upload handwritten notes</span>
                  <span className="block text-xs text-muted-foreground">{selected.daysFilled} of 90 days ready</span>
                </span>
              </Link>
            </div>
            <HomeBoard journey={journey} studentAnalyses={studentAnalyses} />
          </>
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
    return (
      <div>
        {notes}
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
