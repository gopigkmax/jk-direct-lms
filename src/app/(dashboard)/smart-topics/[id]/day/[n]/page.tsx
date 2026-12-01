import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, ChevronRight, PencilLine } from 'lucide-react'
import { BackBar } from '@/components/smart-topics/back-bar'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { NotesMarkdown } from '@/components/smart-topics/notes-markdown'
import { DayStudy } from '@/components/smart-topics/day-study'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getDirectorDayView } from '@/modules/mentorship/application/use-cases'
import { MentorshipNotFoundError } from '@/modules/mentorship/domain/programme'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'

/**
 * A day as a director sees it: the SAME study screen a student gets (notes one page at a time, key facts,
 * the quick check), plus one button to edit the day. Back goes to the Smart Topics home.
 */
export default async function DirectorDayPage({ params }: { params: Promise<{ id: string; n: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'smart-topic:manage')) return <NotInYourRole what="managing Smart Topics" />
  const { id, n } = await params
  const dayNumber = Number(n)

  let view
  try {
    view = await getDirectorDayView(programmeRepository, id, dayNumber)
  } catch (err) {
    if (err instanceof MentorshipNotFoundError) notFound()
    throw err
  }
  const home = `/smart-topics?p=${id}`
  const watermark = session.user?.name?.trim() || session.email?.split('@')[0] || 'Director'

  return (
    <div className="mx-auto max-w-2xl">
      <BackBar href={home} label="Smart Topics">
        <Link href={`/smart-topics/${id}/day/${dayNumber}/edit`} className="pill-btn pill-btn-yellow">
          <PencilLine className="size-4" aria-hidden /> Edit this day
        </Link>
      </BackBar>

      <header className="mt-2 mb-6">
        <span className="eyebrow">Day {dayNumber}</span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{view.day?.title ?? 'No notes yet'}</h1>
        {view.day?.titleMl && <p className="ml mt-1 text-lg text-muted-foreground">{view.day.titleMl}</p>}
      </header>

      {view.day ? (
        <DayStudy
          key={dayNumber}
          dayNumber={dayNumber}
          files={view.teacherFiles.map((f) => ({ id: f.id, filename: f.filename, pageCount: f.pageCount }))}
          watermark={watermark}
          keyFacts={view.day.keyFacts}
          typedNotes={view.day.notes ? <section className="sticker p-5 sm:p-6"><NotesMarkdown>{view.day.notes}</NotesMarkdown></section> : null}
          myNotes={null}
          quizSize={view.quizSize}
          passMark={view.passMark}
          initialSeconds={0}
          isRead={false}
          checkPassed={false}
          backHref={home}
          fastest={view.fastest}
          director
          review={view.review}
        />
      ) : (
        <div className="sticker p-6 text-sm">
          <p className="font-semibold">Nothing here yet.</p>
          <p className="mt-1 text-muted-foreground">Upload the handwritten notes for this day and students will see them.</p>
          <Link href={`/smart-topics/${id}/day/${dayNumber}/edit`} className="pill-btn pill-btn-yellow mt-4 inline-flex">
            Add notes
          </Link>
        </div>
      )}

      <nav className="mt-10 flex justify-between gap-3 border-t border-border pt-4 text-sm font-semibold" aria-label="Day navigation">
        {dayNumber > 1 ? (
          <Link href={`/smart-topics/${id}/day/${dayNumber - 1}`} className="inline-flex items-center gap-1 hover:underline">
            <ChevronLeft className="size-4" aria-hidden /> Day {dayNumber - 1}
          </Link>
        ) : (
          <span />
        )}
        {dayNumber < PROGRAMME_DAYS && (
          <Link href={`/smart-topics/${id}/day/${dayNumber + 1}`} className="inline-flex items-center gap-1 hover:underline">
            Day {dayNumber + 1} <ChevronRight className="size-4" aria-hidden />
          </Link>
        )}
      </nav>
    </div>
  )
}
