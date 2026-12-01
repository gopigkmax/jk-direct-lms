import type { AttemptEntity, MockTestEntity, QuestionEntity } from '../domain/mock-test'

export interface TestRepository {
  listForCourse(courseId: string): Promise<(MockTestEntity & { questionCount: number })[]>
  findTest(id: string): Promise<MockTestEntity | null>
  createTest(courseId: string, data: { title: string; durationMinutes: number | null }): Promise<MockTestEntity>
  listQuestions(testId: string): Promise<QuestionEntity[]>
  addQuestion(
    testId: string,
    data: { text: string; options: string[]; correctIndex: number; explanation: string | null },
  ): Promise<QuestionEntity>
  saveAttempt(data: {
    testId: string
    appUserId: string
    score: number
    total: number
    correct: number
    wrong: number
    answers: (number | null)[]
  }): Promise<AttemptEntity>
  listAttempts(testId: string, appUserId: string): Promise<AttemptEntity[]>
}
