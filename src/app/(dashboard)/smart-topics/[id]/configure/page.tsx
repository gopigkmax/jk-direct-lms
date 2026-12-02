import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BackBar } from '@/components/smart-topics/back-bar'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { BulkNotesUploader } from '@/components/smart-topics/bulk-notes-uploader'
import { ExamBank } from '@/components/smart-topics/exam-bank'
import { JourneyPlan } from '@/components/smart-topics/journey-plan'
import { EnrolForm, PublishToggle } from '@/components/smart-topics/manage-forms'
import { ProgrammeSettings } from '@/components/smart-topics/programme-settings'
import { StudentTracker } from '@/components/smart-topics/student-tracker'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getDirectorJourney, listStudentTracks } from '@/modules/mentorship/application/use-cases'
import { PROGRAMME_DAYS, todayInAppZone } from '@/modules/mentorship/domain/schedule'

const TABS = [
  { key: 'notes', label: 'Notes' },
  { key: 'exams', label: 'Exams' },
  { key: 'students', label: 'Students' },
  { key: 'settings', label: 'Settings' },
] as const
type Tab = (typeof TABS)[number]['key']

/**
 * Configure a session: four short tabs instead of one long page. Only directors reach it.
 * Back goes to Settings, where sessions are configured.
 */
export default async function ConfigurePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'smart-topic:manage')) return <NotInYourRole what="configuring Smart Topics" />
  const { id } = await params
  const { tab: rawTab } = await searchParams
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : 'notes'
  const programme = await programmeRepository.findProgramme(id)
  if (!programme) notFound()
  const today = todayInAppZone()

  let content: React.ReactNode
  if (tab === 'notes') {
    const [journey, days] = await Promise.all([getDirectorJourney(programmeRepository, id, session.user?.id ?? 'director', today), programmeRepository.listDays(id)])
    const have = new Set(days.map((d) => d.dayNumber))
    const firstEmpty = Array.from({ length: PROGRAMME_DAYS }, (_, i) => i + 1).find((n) => !have.has(n)) ?? 1
    content = (
      <div className="space-y-8">
        <BulkNotesUploader programmeId={id} firstEmptyDay={firstEmpty} />
        {journey && (
          <section>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="text-lg font-bold tracking-tight">
                The 90 <span className="serif-i">days</span>
              </h2>
              <p className="text-sm text-muted-foreground">{days.length} of {PROGRAMME_DAYS} have notes · tap a day to edit it</p>
            </div>
            <JourneyPlan
              days={journey.days}
              exams={journey.exams}
              currentDay={journey.currentDay}
              startsOn={journey.enrolment.startsOn}
              dayBase={`/smart-topics/${id}/day`}
              daySuffix="/edit?from=configure"
              examSuffix="?from=configure"
              examBase={`/smart-topics/${id}/exam`}
              director
            />
          </section>
        )}
      </div>
    )
  } else if (tab === 'exams') {
    content = <ExamBank programmeId={id} exams={await programmeRepository.listExams(id)} />
  } else if (tab === 'students') {
    const tracks = await listStudentTracks(programmeRepository, id, today)
    content = (
      <div className="space-y-6">
        <div className="sticker tape p-5">
          <EnrolForm programmeId={id} />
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
    <div className="mx-auto max-w-3xl space-y-6">
      <BackBar href="/settings" label="Configure">
        <div className="flex items-center gap-3">
          <span className={cn('rounded-full px-3 py-1 text-xs font-bold', programme.published ? 'bg-foreground text-background' : 'bg-muted')}>{programme.published ? 'Live' : 'Draft'}</span>
          <PublishToggle programmeId={id} published={programme.published} />
        </div>
      </BackBar>

      <div>
        <p className="eyebrow">Configure</p>
        <h1 className="st-display mt-2 text-3xl sm:text-4xl">{programme.title}</h1>
      </div>

      <nav className="flex gap-1.5 overflow-x-auto" aria-label="Configure sections">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/smart-topics/${id}/configure?tab=${t.key}`}
            aria-current={t.key === tab ? 'page' : undefined}
            className={cn('shrink-0 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors', t.key === tab ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {content}
    </div>
  )
}
