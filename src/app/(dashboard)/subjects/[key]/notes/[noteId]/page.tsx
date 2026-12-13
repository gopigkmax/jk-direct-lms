import Link from 'next/link'
import { ArrowLeft, ArrowRight, CalendarDays, FileText, Image as ImageIcon, PenLine } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { Board, card } from '@/components/app-shell/module-ui'
import { HeroChip, SideBlock } from '@/components/app-shell/detail-ui'
import { SubjectHead } from '@/components/subjects/subject-head'
import { GROUP_LOOK } from '@/components/subjects/look'
import { DeleteNote } from '@/components/subjects/subject-forms'
import { GenerateQuiz } from '@/components/subjects/quiz-generate'
import { FilePages } from '@/components/tasks/file-pages'
import { NotesMarkdown } from '@/components/smart-topics/notes-markdown'
import { cn } from '@/lib/utils'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { getNote, getPracticeQuizzes, getSubjectNotes } from '@/modules/subjects/application/use-cases'

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })

/** One note: typed notes as text, or the uploaded file as pages. Beside it, the subject's other notes; below, a quiz from it with AI. */
export default async function SubjectNotePage({ params }: { params: Promise<{ key: string; noteId: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'subject:view')) return <NotInYourRole what="subjects" />
  const { key, noteId } = await params
  const [{ subject, note }, { notes }] = await Promise.all([getNote(subjectRepository, key, noteId), getSubjectNotes(subjectRepository, key)])
  const staff = sessionCan(session, 'subject:manage')
  const practice = !staff && sessionCan(session, 'subject:practice') && session.user?.id ? await getPracticeQuizzes(subjectRepository, key, session.user.id, new Date()) : null
  const one = [{ id: note.id, title: note.title }]
  const hex = GROUP_LOOK[subject.group].hex
  const isPdf = note.contentType === 'application/pdf'
  const kind = note.body ? { icon: PenLine, text: 'Typed notes' } : isPdf ? { icon: FileText, text: `PDF · ${note.pageCount} ${note.pageCount === 1 ? 'page' : 'pages'}` } : { icon: ImageIcon, text: 'Photo' }
  const words = note.body ? note.body.split(/\s+/).filter(Boolean).length : 0
  const at = notes.findIndex((n) => n.id === note.id)
  const prev = at > 0 ? notes[at - 1] : null
  const next = at >= 0 && at < notes.length - 1 ? notes[at + 1] : null
  const noteHref = (id: string) => `/subjects/${key}/notes/${id}`

  const side =
    notes.length > 1 ? (
      <SideBlock title="More notes" right={`${at + 1} of ${notes.length}`}>
        <ul className="max-h-96 space-y-1 overflow-y-auto">
          {notes.map((n) => (
            <li key={n.id}>
              <Link
                href={noteHref(n.id)}
                aria-current={n.id === note.id ? 'page' : undefined}
                className={cn('flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm transition', n.id === note.id ? 'font-semibold text-white' : 'font-semibold hover:bg-[#F7F8FC]')}
                style={n.id === note.id ? { background: hex } : undefined}
              >
                <span className="size-2 shrink-0 rounded-full" style={{ background: n.id === note.id ? '#fff' : hex }} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{n.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      </SideBlock>
    ) : undefined

  const navBtn = 'flex min-w-0 flex-1 items-center gap-2 rounded-3xl bg-surface p-3 text-sm font-bold shadow-soft transition hover:-translate-y-0.5'
  return (
    <div>
      <SubjectHead
        subject={subject}
        back={`/subjects/${key}?tab=notes`}
        backLabel={subject.name}
        title={note.title}
        right={staff ? <span className="flex rounded-full bg-surface p-0.5"><DeleteNote noteId={note.id} after={`/subjects/${key}?tab=notes`} /></span> : undefined}
        chips={
          <>
            <HeroChip icon={kind.icon}>{kind.text}</HeroChip>
            {words > 0 && <HeroChip>{`~${Math.max(1, Math.round(words / 200))} min read`}</HeroChip>}
            <HeroChip icon={CalendarDays}>{dateFmt.format(note.createdAt)}</HeroChip>
          </>
        }
      />
      <Board side={side}>
        {note.body ? (
          <article className={cn(card, 'p-4 text-[15px] sm:p-6')}>
            <NotesMarkdown>{note.body}</NotesMarkdown>
          </article>
        ) : (
          <FilePages files={[{ id: note.id, filename: note.filename ?? 'notes', pageCount: note.pageCount }]} large base="/api/subjects/notes" />
        )}
        {staff && <GenerateQuiz mode="draft" subjectKey={key} notes={one} />}
        {practice && <GenerateQuiz mode="practice" subjectKey={key} notes={one} leftToday={practice.leftToday} />}
        {(prev || next) && (
          <nav className="flex gap-2.5" aria-label="Other notes">
            {prev ? (
              <Link href={noteHref(prev.id)} className={navBtn}>
                <ArrowLeft className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 truncate">{prev.title}</span>
              </Link>
            ) : (
              <span className="flex-1" />
            )}
            {next ? (
              <Link href={noteHref(next.id)} className={cn(navBtn, 'justify-end text-right')}>
                <span className="min-w-0 truncate">{next.title}</span>
                <ArrowRight className="size-4 shrink-0" aria-hidden />
              </Link>
            ) : (
              <span className="flex-1" />
            )}
          </nav>
        )}
      </Board>
    </div>
  )
}
