import { after } from 'next/server'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { CourseView, type CourseTab } from '@/components/crash-course/course-view'
import { translateInBackground } from '@/modules/crash-course/infrastructure/background-translation'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'
import { getBanner, getBoard, mlOf } from '@/modules/crash-course/application/crash-course'
import { summarizeResults } from '@/modules/crash-course/domain/crash-course'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'
import { dateInIst } from '@/modules/tasks/domain/task'

/**
 * The crash course. Students (while the director has it on) see their exams; the director uploads, sets up
 * the topics and reads every student's marks here.
 */
export default async function CrashCoursePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const session = await getAccessSession()
  if (!session) return <NotInYourRole what="the crash course" />
  const today = dateInIst(new Date())
  // Looking after the exam night clears the questions (the banner does the same on Home).
  await getBanner(crashCourseRepository, today).catch(() => null)
  const manager = sessionCan(session, 'task:manage')
  const board = await getBoard(crashCourseRepository, session.user?.id ?? null, today)
  const view = (await searchParams).view
  const tab: CourseTab = view === 'students' || view === 'settings' ? view : 'topics'
  const questions = manager ? await Promise.all(board.topics.map((t) => crashCourseRepository.listQuestions(t.topic.id))) : []
  // Anything still in one language is translated behind the page (ones that failed wait for the next upload).
  if (questions.flat().some((q) => !mlOf(q) && !q.mlNote)) after(() => translateInBackground(session.user?.id ?? null))

  let results = null
  if (manager && tab === 'students') {
    const [rows, roster] = await Promise.all([crashCourseRepository.listResults(), taskRepository.listStudents()])
    const open = board.topics.filter((t) => t.topic.questions > 0).map((t) => t.topic)
    results = summarizeResults(rows, roster.map((s) => ({ appUserId: s.id, name: s.name || s.email })), open)
  }

  // What each uploaded file gave, across the topics.
  const files = new Map<string, { questions: number; topics: Set<string> }>()
  questions.forEach((list, i) => {
    for (const q of list) {
      if (!q.sourceFile) continue
      const f = files.get(q.sourceFile) ?? { questions: 0, topics: new Set<string>() }
      f.questions += 1
      f.topics.add(board.topics[i].topic.title)
      files.set(q.sourceFile, f)
    }
  })

  return (
    <>
      <AgentNotes place="crash-course" label="Crash course" />
      <CourseView board={board} manager={manager} tab={tab} files={[...files].map(([name, f]) => ({ name, questions: f.questions, topics: [...f.topics].join(', ') }))} results={results} />
    </>
  )
}
