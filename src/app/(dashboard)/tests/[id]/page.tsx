import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { requireAccess, sessionCan } from '@/modules/access/session'
import { testRepository } from '@/modules/tests/infrastructure/prisma-test-repository'
import { getMyResult, getTestForTaking } from '@/modules/tests/application/use-cases'
import { AddQuestionForm, TestRunner } from './test-runner'

export default async function TestPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAccess()
  if (!sessionCan(session, 'course:view')) notFound()
  const { id } = await params
  const data = await getTestForTaking(testRepository, id)
  if (!data) notFound()
  const { test, questions } = data
  const canManage = sessionCan(session, 'course:manage')
  const taken = !canManage && session.user ? await getMyResult(testRepository, test.id, session.user.id) : null

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href={`/courses/${test.courseId}`}
          className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden /> Back to course
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">{test.title}</h1>
        <p className="text-sm text-muted-foreground">
          {questions.length} questions
          {test.durationMinutes ? ` · ${test.durationMinutes} minutes` : ''} · 1 mark for each right answer, ⅓ off for
          each wrong one
        </p>
      </div>

      {canManage && <AddQuestionForm testId={test.id} />}

      {questions.length === 0 ? (
        <div className="rounded-2xl border border-dashed py-12 text-center text-sm text-muted-foreground">
          No questions yet
        </div>
      ) : (
        <TestRunner testId={test.id} questions={questions} taken={taken} canRetake={canManage} />
      )}
    </div>
  )
}
