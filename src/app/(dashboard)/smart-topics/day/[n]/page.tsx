import Link from 'next/link'
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react'
import { BackBar } from '@/components/smart-topics/back-bar'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { NotesMarkdown } from '@/components/smart-topics/notes-markdown'
import { FileUploader } from '@/components/smart-topics/file-uploader'
import { MyNotesViewer } from '@/components/smart-topics/my-notes-viewer'
import { DayStudy } from '@/components/smart-topics/day-study'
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
      <div className="sticker tape mx-auto mt-6 max-w-md p-8 text-center">
        <h1 className="text-xl font-bold tracking-tight">Not open yet</h1>
        <p className="mt-1 text-sm text-muted-foreground">{problem}.</p>
        <Link href="/smart-topics" className="pill-btn mt-5 justify-center">Back to Smart Topics</Link>
      </div>
    )
  }

  const backHref = '/smart-topics'
  const prev = dayNumber > 1 ? dayNumber - 1 : null
  // The next day opens only when its date comes AND this day is saved; otherwise say which of the two is missing.
  const hasNext = dayNumber < PROGRAMME_DAYS
  const next = hasNext && dayNumber < view.unlockedThrough ? dayNumber + 1 : null
  const nextLocked = hasNext && !next
    ? view.isRead
      ? `Day ${dayNumber + 1} opens ${formatDate(addDays(view.date, 1))}`
      : `Save this day to unlock Day ${dayNumber + 1}`
    : null

  return (
    <div className="mx-auto max-w-2xl">
      <BackBar href={backHref} label="Smart Topics" />

      <header className="mt-3 mb-6">
        <span className="eyebrow">Day {dayNumber} · {formatDate(view.date)}</span>
        {view.day ? (
          <>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight sm:mt-2 sm:text-4xl">{view.day.title}</h1>
            {view.day.titleMl && <p className="ml mt-1 text-lg text-muted-foreground">{view.day.titleMl}</p>}
          </>
        ) : (
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Topic coming soon</h1>
        )}
      </header>

      {view.day ? (
        <DayStudy
          key={dayNumber}
          dayNumber={dayNumber}
          files={view.teacherFiles.map((f) => ({ id: f.id, filename: f.filename, pageCount: f.pageCount }))}
          watermark={watermarkName(session)}
          keyFacts={view.day.keyFacts}
          typedNotes={view.day.notes ? <section className="sticker p-4 sm:p-6"><NotesMarkdown>{view.day.notes}</NotesMarkdown></section> : null}
          myNotes={
            <section className="sticker-flat p-5">
              <h2 className="text-base font-bold tracking-tight">
                My <span className="serif-i">notes</span>
              </h2>
              <p className="mt-1 mb-3 text-sm text-muted-foreground">Upload your own handwritten notes for +5 points (once a day).</p>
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
          fastest={view.fastest}
        />
      ) : (
        <p className="sticker-flat p-6 text-sm text-muted-foreground">Your teacher is still preparing this day. Check back soon.</p>
      )}

      <nav className="mt-10 flex justify-between gap-3 border-t pt-4 text-sm font-semibold" aria-label="Day navigation">
        {prev ? (
          <Link href={`/smart-topics/day/${prev}`} className="inline-flex items-center gap-1 hover:underline">
            <ChevronLeft className="size-4" aria-hidden /> Day {prev}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/smart-topics/day/${next}`} className="inline-flex items-center gap-1 hover:underline">
            Day {next} <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : (
          nextLocked && (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Lock className="size-4" aria-hidden /> {nextLocked}
            </span>
          )
        )}
      </nav>
    </div>
  )
}
