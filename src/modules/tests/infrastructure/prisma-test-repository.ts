import { prisma } from '@/lib/db'
import type { TestRepository } from '../application/ports'
import type { AttemptEntity } from '../domain/mock-test'

type AttemptRow = Omit<AttemptEntity, 'answers'> & { answers: unknown }

function toAttempt(row: AttemptRow): AttemptEntity {
  return { ...row, answers: (Array.isArray(row.answers) ? row.answers : []) as (number | null)[] }
}

/** The only place in the tests module that knows about Prisma. */
export class PrismaTestRepository implements TestRepository {
  async listForCourse(courseId: string) {
    const rows = await prisma.mockTest.findMany({
      where: { courseId },
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { questions: true } } },
    })
    return rows.map(({ _count, ...t }) => ({ ...t, questionCount: _count.questions }))
  }

  findTest(id: string) {
    return prisma.mockTest.findUnique({ where: { id } })
  }

  createTest(courseId: string, data: { title: string; durationMinutes: number | null }) {
    return prisma.mockTest.create({ data: { ...data, courseId } })
  }

  listQuestions(testId: string) {
    return prisma.question.findMany({
      where: { testId },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    })
  }

  async addQuestion(
    testId: string,
    data: { text: string; options: string[]; correctIndex: number; explanation: string | null },
  ) {
    const last = await prisma.question.aggregate({ where: { testId }, _max: { position: true } })
    return prisma.question.create({ data: { ...data, testId, position: (last._max.position ?? 0) + 1 } })
  }

  async saveAttempt(data: {
    testId: string
    appUserId: string
    score: number
    total: number
    correct: number
    wrong: number
    answers: (number | null)[]
  }) {
    return toAttempt(await prisma.attempt.create({ data }))
  }

  async listAttempts(testId: string, appUserId: string) {
    const rows = await prisma.attempt.findMany({
      where: { testId, appUserId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    })
    return rows.map(toAttempt)
  }
}

export const testRepository = new PrismaTestRepository()
