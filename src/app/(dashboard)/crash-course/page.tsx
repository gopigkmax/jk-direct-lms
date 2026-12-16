import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { CourseView } from '@/components/crash-course/course-view'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'
import { getBanner, getBoard } from '@/modules/crash-course/application/crash-course'
import { summarizeResults } from '@/modules/crash-course/domain/crash-course'
import { dateInIst } from '@/modules/tasks/domain/task'

/**
 * The crash course: one page of small topics. Every student sees them (while the director has the course on)
 * and starts each topic's exam from here; the director adds topics and questions on this same page.
 */
export default async function CrashCoursePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const session = await getAccessSession()
  if (!session) return <NotInYourRole what="the crash course" />
  const today = dateInIst(new Date())
  // Looking after the exam night clears the questions (the banner does the same on Home).
  await getBanner(crashCourseRepository, today).catch(() => null)
  const manager = sessionCan(session, 'task:manage')
  const board = await getBoard(crashCourseRepository, session.user?.id ?? null, today)
  // Staff switch between the topics and every student's results.
  const results = manager && (await searchParams).view === 'results' ? summarizeResults(await crashCourseRepository.listResults()) : null
  const questions = manager ? await Promise.all(board.topics.map((t) => crashCourseRepository.listQuestions(t.topic.id))) : []

  return (
    <>
      <AgentNotes place="crash-course" label="Crash course" />
      <CourseView board={board} manager={manager} questions={questions} results={results} />
    </>
  )
}
