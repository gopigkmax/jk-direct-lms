import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, ChevronRight, PencilLine } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { NotesMarkdown } from '@/components/smart-topics/notes-markdown'
import { DayStudy } from '@/components/smart-topics/day-study'
import { DayHero } from '@/components/smart-topics/day-hero'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { getDirectorDayView } from '@/modules/mentorship/application/use-cases'
import { MentorshipNotFoundError } from '@/modules/mentorship/domain/programme'
import { PROGRAMME_DAYS, todayInAppZone } from '@/modules/mentorship/domain/schedule'

/**
 * A day as a director sees it: the SAME three steps a student gets (notes, key facts, quick check), with
 * nothing saved and the question bank shown with its answers, plus a way to edit the day on Configure.
 */
export default async function DirectorDayPage({ params }: { params: Promise<{ id: string; n: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'smart-topic:manage')) return <NotInYourRole what="managing Smart Topics" />
  const { id, n } = await params
  const dayNumber = Number(n)

  let view
  try {
    view = await getDirectorDayView(programmeRepository, id, dayNumber, todayInAppZone())
  } catch (err) {
    if (err instanceof MentorshipNotFoundError) notFound()
    throw err
  }
  const home = `/smart-topics?p=${id}`
  const editHref = `/smart-topics/${id}/configure?tab=notes&day=${dayNumber}`
  const watermark = session.user?.name?.trim() || session.email?.split('@')[0] || 'Director'

  return (
    <div className="mx-auto max-w-2xl">
      <DayHero
        dayNumber={dayNumber}
        title={view.day?.title ?? 'No notes yet'}
        sub="Preview"
        back={{ href: home, label: 'Smart Topics' }}
        action={
          <Link href={editHref} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#f2b705] px-3 text-[13px] font-extrabold text-[#14153b] hover:brightness-105">
            <PencilLine className="size-3.5" aria-hidden /> Edit
          </Link>
        }
      />

      {view.day ? (
        <DayStudy
          key={dayNumber}
          dayNumber={dayNumber}
          files={view.teacherFiles.map((f) => ({ id: f.id, filename: f.filename, pageCount: f.pageCount }))}
          watermark={watermark}
          keyFacts={view.day.keyFacts}
          typedNotes={view.day.notes ? <section className="rounded-2xl bg-white p-5 ring-1 ring-[#E6E8F0] sm:p-6"><NotesMarkdown>{view.day.notes}</NotesMarkdown></section> : null}
          myNotes={null}
          quizSize={view.quizSize}
          passMark={view.passMark}
          initialSeconds={0}
          isRead={false}
          checkPassed={false}
          backHref={home}
          fastest={view.fastest}
          factsAcknowledged={false}
          director
          review={view.review}
          editHref={editHref}
        />
      ) : (
        <div className="rounded-2xl bg-white p-6 text-sm ring-1 ring-[#E6E8F0]">
          <p className="font-bold">Nothing here yet.</p>
          <p className="mt-1 text-[#5f6178]">Add the handwritten notes for this day and the AI writes its key facts and quick check.</p>
          <Link href={editHref} className="pill-btn pill-btn-yellow mt-4 inline-flex">
            Add notes
          </Link>
        </div>
      )}

      <nav className="mt-8 flex justify-between gap-3 border-t border-[#E6E8F0] pt-4 text-sm font-bold" aria-label="Day navigation">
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
