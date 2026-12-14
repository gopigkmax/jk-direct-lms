import {
  TestConflictError,
  TestNotFoundError,
  normalizeNewQuestion,
  normalizeNewTest,
  scoreAttempt,
  type AttemptEntity,
  type MockTestEntity,
  type QuestionEntity,
} from '../domain/mock-test'
import type { TestRepository } from './ports'

export function listTestsForCourse(repo: TestRepository, courseId: string) {
  return repo.listForCourse(courseId)
}

export function createTest(
  repo: TestRepository,
  courseId: string,
  input: { title?: string | null; durationMinutes?: number | string | null },
): Promise<MockTestEntity> {
  return repo.createTest(courseId, normalizeNewTest(input))
}

export async function addQuestion(
  repo: TestRepository,
  testId: string,
  input: Parameters<typeof normalizeNewQuestion>[0],
): Promise<QuestionEntity> {
  if (!(await repo.findTest(testId))) throw new TestNotFoundError(testId)
  return repo.addQuestion(testId, normalizeNewQuestion(input))
}

/** What a student sees while taking the test: questions WITHOUT the answers. */
export type PublicQuestion = Omit<QuestionEntity, 'correctIndex' | 'explanation'>

export async function getTestForTaking(
  repo: TestRepository,
  testId: string,
): Promise<{ test: MockTestEntity; questions: PublicQuestion[] } | null> {
  const test = await repo.findTest(testId)
  if (!test) return null
  const questions = await repo.listQuestions(testId)
  return {
    test,
    questions: questions.map((q) => ({
      id: q.id,
      testId: q.testId,
      position: q.position,
      text: q.text,
      options: q.options,
    })),
  }
}

export type AttemptResult = ReturnType<typeof scoreAttempt> & {
  attempt: AttemptEntity
  /** Revealed only AFTER submitting: the right answer and why. */
  review: { correctIndex: number; explanation: string | null; chosen: number | null }[]
}

export async function submitAttempt(
  repo: TestRepository,
  testId: string,
  appUserId: string,
  answers: (number | null)[],
  who: { canRetake: boolean } = { canRetake: false },
): Promise<AttemptResult> {
  if (!(await repo.findTest(testId))) throw new TestNotFoundError(testId)
  // One attempt: only the staff who build tests may run one again, to check it.
  if (!who.canRetake && (await repo.listAttempts(testId, appUserId)).length > 0) throw new TestConflictError('you have already taken this test')
  const questions = await repo.listQuestions(testId)
  const marks = scoreAttempt(questions, answers)
  const clean = questions.map((_, i) => (typeof answers[i] === 'number' ? answers[i] : null))
  const attempt = await repo.saveAttempt({
    testId,
    appUserId,
    score: marks.score,
    total: marks.total,
    correct: marks.correct,
    wrong: marks.wrong,
    answers: clean,
  })
  return resultOf(questions, attempt)
}

function resultOf(questions: QuestionEntity[], attempt: AttemptEntity): AttemptResult {
  return {
    score: attempt.score,
    total: attempt.total,
    correct: attempt.correct,
    wrong: attempt.wrong,
    unanswered: attempt.total - attempt.correct - attempt.wrong,
    attempt,
    review: questions.map((q, i) => ({
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      chosen: attempt.answers[i] ?? null,
    })),
  }
}

/** The result of a test this person has already taken, or null. */
export async function getMyResult(repo: TestRepository, testId: string, appUserId: string): Promise<AttemptResult | null> {
  const attempt = (await repo.listAttempts(testId, appUserId))[0]
  return attempt ? resultOf(await repo.listQuestions(testId), attempt) : null
}

export function listMyAttempts(repo: TestRepository, testId: string, appUserId: string) {
  return repo.listAttempts(testId, appUserId)
}
