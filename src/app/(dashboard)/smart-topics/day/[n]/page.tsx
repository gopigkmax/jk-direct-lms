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
import { notesOnly, getDayView, type DayView } from '@/modules/mentorship/application/use-cases'
import { MentorshipNotFoundError, MentorshipValidationError } from '@/modules/mentorship/domain/programme'
import { PROGRAMME_DAYS, addDays, todayInAppZone } from '@/modules/mentorship/domain/schedule'
import { findNotesEnd } from '@/modules/mentorship/infrastructure/notes-files'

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
      <div className="mx-auto mt-6 max-w-md rounded-3xl bg-surface p-8 text-center shadow-soft">
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-night text-on-night">
          <Lock className="size-5" aria-hidden />
        </span>
        <h1 className="mt-3 text-xl font-semibold">Not open yet</h1>
        <p className="mt-1 text-sm text-[#5a6b65]">{problem}.</p>
        <Link href="/smart-topics" className="st-start mt-5 inline-flex !h-11 !px-6 !text-sm">
          Back to Smart Topics
        </Link>
      </div>
    )
  }
  // Students study from the notes; the practice questions after them are not shown.
  const notes = await notesOnly(programmeRepository, view.teacherFiles, findNotesEnd)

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
    <div className="grid items-start gap-4 max-sm:gap-2.5 lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="space-y-3 lg:sticky lg:top-[calc(var(--view-as-h,0px)+var(--bar-h)+0.75rem)]">
      <DayHero dayNumber={dayNumber} title={view.day?.title ?? 'Topic coming soon'} sub={formatDate(view.date)} back={{ href: backHref, label: 'Smart Topics' }} chip={chip} action={
        // Below lg the day arrows sit in the head, instead of on a row of their own.
        <span className="flex gap-1.5 lg:hidden">
          {prev && (
            <Link href={`/smart-topics/day/${prev}`} aria-label={`Day ${prev}`} className="flex size-9 items-center justify-center rounded-full border border-white/30 bg-white/15">
              <ChevronLeft className="size-4" aria-hidden />
            </Link>
          )}
          {next && (
            <Link href={`/smart-topics/day/${next}`} aria-label={`Day ${next}`} className="flex size-9 items-center justify-center rounded-full border border-white/30 bg-white/15">
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          )}
        </span>
      } />
      <nav className="flex items-center justify-between gap-3 text-sm font-bold max-lg:hidden" aria-label="Day navigation">
        {prev ? (
          <Link href={`/smart-topics/day/${prev}`} className="inline-flex h-10 items-center gap-1 rounded-full bg-surface px-4 shadow-soft hover:bg-[#f4f8f6]">
            <ChevronLeft className="size-4" aria-hidden /> Day {prev}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/smart-topics/day/${next}`} className="inline-flex h-10 items-center gap-1 rounded-full bg-surface px-4 shadow-soft hover:bg-[#f4f8f6]">
            Day {next} <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : (
          nextLocked && (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-right text-xs text-[#5a6b65] sm:text-sm">
              <Lock className="size-4" aria-hidden /> {nextLocked}
            </span>
          )
        )}
      </nav>
      </div>
      <div className="min-w-0">

      {view.day ? (
        <DayStudy
          key={dayNumber}
          dayNumber={dayNumber}
          files={notes.map((f) => ({ id: f.id, filename: f.filename, pageCount: f.pageCount, language: f.language }))}
          watermark={watermarkName(session)}
          keyFacts={view.day.keyFacts}
          typedNotes={view.day.notes ? <section className="rounded-3xl bg-surface p-4 shadow-soft sm:p-6"><NotesMarkdown>{view.day.notes}</NotesMarkdown></section> : null}
          myNotes={
            <section className="rounded-3xl bg-surface p-4 shadow-soft sm:p-5">
              <h2 className="text-base font-semibold">My notes</h2>
              <p className="mt-0.5 mb-3 text-sm text-[#5a6b65]">Upload your own handwritten notes for +5 points (once a day).</p>
              {view.myFiles.length > 0 && (
                <div className="mb-3">
                  <MyNotesViewer files={view.myFiles.map((f) => ({ id: f.id, filename: f.filename, pageCount: f.pageCount }))} name={watermarkName(session)} />
                </div>
              )}
              <FileUploader as="student" dayNumber={dayNumber} label="Upload my notes" />
            </section>
          }
          quizSize={view.quizSize}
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
        <p className="rounded-3xl bg-surface p-6 text-sm text-[#5a6b65] shadow-soft">Your teacher is still preparing this day. Check back soon.</p>
      )}
      </div>

    </div>
  )
}
