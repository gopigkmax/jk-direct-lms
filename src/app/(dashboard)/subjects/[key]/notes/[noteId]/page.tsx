import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { SubjectHead } from '@/components/subjects/subject-head'
import { DeleteNote } from '@/components/subjects/subject-forms'
import { GenerateQuiz } from '@/components/subjects/quiz-generate'
import { FilePages } from '@/components/tasks/file-pages'
import { NotesMarkdown } from '@/components/smart-topics/notes-markdown'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { getNote, getPracticeQuizzes } from '@/modules/subjects/application/use-cases'

/** One note: typed notes as text, or the uploaded file as pages. Below it, a quiz from it with AI. */
export default async function SubjectNotePage({ params }: { params: Promise<{ key: string; noteId: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'subject:view')) return <NotInYourRole what="subjects" />
  const { key, noteId } = await params
  const { subject, note } = await getNote(subjectRepository, key, noteId)
  const staff = sessionCan(session, 'subject:manage')
  const practice = !staff && sessionCan(session, 'subject:practice') && session.user?.id ? await getPracticeQuizzes(subjectRepository, key, session.user.id, new Date()) : null
  const one = [{ id: note.id, title: note.title }]
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <SubjectHead subject={subject} back={`/subjects/${key}?tab=notes`} backLabel={subject.name} title={note.title}>
        {staff && (
          <div className="flex justify-end">
            <DeleteNote noteId={note.id} after={`/subjects/${key}?tab=notes`} />
          </div>
        )}
      </SubjectHead>
      {note.body ? (
        <article className="rounded-[22px] bg-white p-4 text-[15px] ring-1 ring-[#ece6d6] sm:p-6">
          <NotesMarkdown>{note.body}</NotesMarkdown>
        </article>
      ) : (
        <FilePages files={[{ id: note.id, filename: note.filename ?? 'notes', pageCount: note.pageCount }]} large base="/api/subjects/notes" />
      )}
      {staff && <GenerateQuiz mode="draft" subjectKey={key} notes={one} />}
      {practice && <GenerateQuiz mode="practice" subjectKey={key} notes={one} leftToday={practice.leftToday} />}
    </div>
  )
}
