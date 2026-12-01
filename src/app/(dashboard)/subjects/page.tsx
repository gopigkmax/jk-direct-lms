import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { SubjectsBrowser } from '@/components/subjects/subjects-browser'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { listSubjectCards } from '@/modules/subjects/application/use-cases'

/** Subjects: the PSC syllabus by area, each with its important notes and quizzes. */
export default async function SubjectsPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'subject:view')) return <NotInYourRole what="subjects" />
  const staff = sessionCan(session, 'subject:manage')
  const subjects = await listSubjectCards(subjectRepository, { canManage: staff, appUserId: session.user?.id ?? null })
  return (
    <div className="space-y-5">
      <h1 className="display text-[28px] font-bold sm:text-4xl">Subjects</h1>
      <AgentNotes place="subjects" label="Subjects" permission="subject:view" />
      <SubjectsBrowser subjects={subjects} staff={staff} />
    </div>
  )
}
