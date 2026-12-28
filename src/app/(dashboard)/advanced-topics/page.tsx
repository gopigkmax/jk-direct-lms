import { after } from 'next/server'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { CourseView, type CourseTab } from '@/components/advanced-topics/course-view'
import { translateInBackground } from '@/modules/advanced-topics/infrastructure/background-translation'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'
import { getBoard, mlOf } from '@/modules/advanced-topics/application/advanced-topics'
import { summarizeResults } from '@/modules/advanced-topics/domain/advanced-topics'
import { taskRepository } from '@/modules/tasks/infrastructure/prisma-task-repository'

/**
 * Advanced Topics. Students (while the director has it on) see their exams; the director uploads, sets up
 * the topics and reads every student's marks here.
 */
export default async function AdvancedTopicsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'advanced-topic:view')) return <NotInYourRole what="Advanced Topics" />
  const manager = sessionCan(session, 'advanced-topic:manage')
  const board = await getBoard(advancedTopicsRepository, session.user?.id ?? null)
  const view = (await searchParams).view
  const tab: CourseTab = view === 'students' || view === 'settings' ? view : 'topics'
  const questions = manager ? await Promise.all(board.topics.map((t) => advancedTopicsRepository.listQuestions(t.topic.id))) : []
  // Anything still without Malayalam is translated behind the page (ones that failed before are tried again, last).
  if (questions.flat().some((q) => !mlOf(q))) after(() => translateInBackground(session.user?.id ?? null))

  let results = null
  if (manager && tab === 'students') {
    const [rows, roster] = await Promise.all([advancedTopicsRepository.listResults(), taskRepository.listStudents()])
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
      <AgentNotes place="advanced-topics" label="Advanced Topics" permission="advanced-topic:view" />
      <CourseView board={board} manager={manager} tab={tab} files={[...files].map(([name, f]) => ({ name, questions: f.questions, topics: [...f.topics].join(', ') }))} results={results} />
    </>
  )
}
