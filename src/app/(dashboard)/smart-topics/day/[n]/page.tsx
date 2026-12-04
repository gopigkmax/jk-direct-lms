import Link from 'next/link'
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { NotesMarkdown } from '@/components/smart-topics/notes-markdown'
import { FileUploader } from '@/components/smart-topics/file-uploader'
import { MyNotesViewer } from '@/components/smart-topics/my-notes-viewer'
import { DayStudy } from '@/components/smart-topics/day-study'
import { DayHero } from '@/components/smart-topics/day-hero'
import { formatDate } from '@/components/smart-topics/format'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getDayView, type DayView } from '@/modules/mentorship/application/use-cases'
import { MentorshipNotFoundError, MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { PROGRAMME_DAYS, addDays, todayInAppZone } from '@/modules/mentorship/domain/schedule'

/** The name stamped over every page of the notes: the student's own. */
function watermarkName(session: { user: { name: string | null } | null; email: string | null }): string {
  return session.user?.name?.trim() || session.email?.split('@')[0] || 'Student'
}

export default async function DayPage({ params }: { params: Promise<{ n: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'smart-topic:view')) return <NotInYourRole what="Smart Topics" />
  const { n } = await params
  const dayNumber = Number(n)
  if (!session.user) return <NotInYourRole what="a Smart Topics programme (you need a student account)" />

  let view: DayView | null = null
  let problem = ''
  try {
    view = await getDayView(programmeRepository, session.user.id, dayNumber, todayInAppZone())
  } catch (err) {
    if (err instanceof MentorshipValidationError || err instanceof MentorshipNotFoundError) problem = err.message
    else throw err
  }
  if (!view) {
    return (
      <div className="mx-auto mt-6 max-w-md rounded-3xl bg-white p-8 text-center ring-1 ring-[#E6E8F0]">
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#14153b] text-[#f2b705]">
          <Lock className="size-5" aria-hidden />
        </span>
        <h1 className="mt-3 text-xl font-extrabold">Not open yet</h1>
        <p className="mt-1 text-sm text-[#5f6178]">{problem}.</p>
        <Link href="/smart-topics" className="st-start mt-5 inline-flex !h-11 !px-6 !text-sm">
          Back to Smart Topics
        </Link>
      </div>
    )
  }

  const backHref = '/smart-topics'
  const prev = dayNumber > 1 ? dayNumber - 1 : null
  const hasNext = dayNumber < PROGRAMME_DAYS
  const next = hasNext && dayNumber < view.unlockedThrough ? dayNumber + 1 : null
  const nextLocked = hasNext && !next ? `Day ${dayNumber + 1} opens ${formatDate(addDays(view.date, 1))}` : null
  const chip = view.isRead
    ? { label: 'Saved', tone: 'blue' as const }
    : dayNumber === view.currentDay
      ? { label: 'Today', tone: 'gold' as const }
      : dayNumber < view.currentDay
        ? { label: 'Catch up', tone: 'rose' as const }
        : null

  return (
    <div className="mx-auto max-w-2xl">
      <DayHero dayNumber={dayNumber} title={view.day?.title ?? 'Topic coming soon'} sub={formatDate(view.date)} back={{ href: backHref, label: 'Smart Topics' }} chip={chip} />

      {view.day ? (
        <DayStudy
          key={dayNumber}
          dayNumber={dayNumber}
          files={view.teacherFiles.map((f) => ({ id: f.id, filename: f.filename, pageCount: f.pageCount }))}
          watermark={watermarkName(session)}
          keyFacts={view.day.keyFacts}
          typedNotes={view.day.notes ? <section className="rounded-2xl bg-white p-4 ring-1 ring-[#E6E8F0] sm:p-6"><NotesMarkdown>{view.day.notes}</NotesMarkdown></section> : null}
          myNotes={
            <section className="rounded-2xl bg-white p-4 ring-1 ring-[#E6E8F0] sm:p-5">
              <h2 className="text-base font-extrabold">My notes</h2>
              <p className="mt-0.5 mb-3 text-sm text-[#5f6178]">Upload your own handwritten notes for +5 points (once a day).</p>
              {view.myFiles.length > 0 && (
                <div className="mb-3">
                  <MyNotesViewer files={view.myFiles.map((f) => ({ id: f.id, filename: f.filename, pageCount: f.pageCount }))} name={watermarkName(session)} />
                </div>
              )}
              <FileUploader as="student" dayNumber={dayNumber} label="Upload my notes" />
            </section>
          }
          quizSize={view.quizSize}
          passMark={view.passMark}
          initialSeconds={view.check?.passed ? (view.check.studySeconds ?? 0) : view.activeSeconds}
          isRead={view.isRead}
          checkPassed={Boolean(view.check?.passed)}
          backHref={backHref}
          after={{ nextHref: next ? `/smart-topics/day/${next}` : null, nextOpens: hasNext && !next ? formatDate(addDays(view.date, 1)) : null }}
          fastest={view.fastest}
          factsAcknowledged={view.factsAcknowledged}
          saved={view.check?.passed ? { score: view.check.score, total: view.check.total, points: view.pointsEarned, medal: view.medal } : null}
          savedReview={view.savedReview ?? null}
        />
      ) : (
        <p className="rounded-2xl bg-white p-6 text-sm text-[#5f6178] ring-1 ring-[#E6E8F0]">Your teacher is still preparing this day. Check back soon.</p>
      )}

      <nav className="mt-6 flex items-center justify-between gap-3 border-t border-[#E6E8F0] pt-4 text-sm font-bold sm:mt-8" aria-label="Day navigation">
        {prev ? (
          <Link href={`/smart-topics/day/${prev}`} className="inline-flex h-10 items-center gap-1 rounded-full bg-white px-4 ring-1 ring-[#E6E8F0] hover:bg-[#F7F8FB]">
            <ChevronLeft className="size-4" aria-hidden /> Day {prev}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/smart-topics/day/${next}`} className="inline-flex h-10 items-center gap-1 rounded-full bg-white px-4 ring-1 ring-[#E6E8F0] hover:bg-[#F7F8FB]">
            Day {next} <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : (
          nextLocked && (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-right text-xs text-[#5f6178] sm:text-sm">
              <Lock className="size-4" aria-hidden /> {nextLocked}
            </span>
          )
        )}
      </nav>
    </div>
  )
}
