import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { monthlyExamRepository as repo } from './prisma-monthly-exam-repository'
import { addMonthlyQuestion, getMonthlyCards, getMonthlyScores, listSubjectExams, publishMonthlyExam, startMonthlyExam, submitMonthlyExam, updateMonthlyQuestion } from '../application/monthly-exam'

/** Real Postgres round trip, in a far-off month it removes again. Skipped unless RUN_DB_TESTS=1. */
const runDb = process.env.RUN_DB_TESTS === '1'
const TAG = `it-monthly-${Date.now()}`
const question = { text: 'Capital of Kerala?', options: ['Kochi', 'Thiruvananthapuram'], correctIndex: 0 }

describe.skipIf(!runDb)('monthly exams (integration)', () => {
  afterAll(async () => {
    await prisma.monthlyExam.deleteMany({ where: { month: { in: ['2098-03', '2098-04'] } } })
    await prisma.appUser.deleteMany({ where: { email: `${TAG}@example.test` } })
  })

  it('sets up, opens, sits and marks one subject beside another in the same month', { timeout: 60_000 }, async () => {
    const student = await prisma.appUser.create({ data: { email: `${TAG}@example.test`, name: 'Test Student', role: 'student' } })
    await listSubjectExams(repo, 'vocabulary', '2098-03-05')
    const [, exam] = await listSubjectExams(repo, 'maths', '2098-03-05')
    expect((await listSubjectExams(repo, 'maths', '2098-03-05')).slice(0, 2).map((e) => e.month)).toEqual(['2098-04', '2098-03'])

    await addMonthlyQuestion(repo, exam.id, question)
    const [q] = await repo.listQuestions(exam.id)
    await updateMonthlyQuestion(repo, exam.id, q.id, { ...question, correctIndex: 1 })
    expect((await getMonthlyCards(repo, student.id, '2098-03-05')).maths?.exam.id).not.toBe(exam.id)
    await publishMonthlyExam(repo, exam.id, true, '2098-03-05')

    const now = new Date('2098-03-05T06:00:00Z')
    await startMonthlyExam(repo, exam.id, student.id, now)
    // The database stamps the real time; this exam is far off.
    await prisma.monthlyExamStart.updateMany({ where: { examId: exam.id }, data: { startedAt: now } })
    expect((await submitMonthlyExam(repo, exam.id, student.id, [1], now)).score).toBe(1)
    expect((await getMonthlyCards(repo, student.id, '2098-03-05')).maths).toMatchObject({ exam: { id: exam.id }, status: 'done', score: { score: 1, total: 1 } })
    expect(await getMonthlyScores(repo, student.id)).toEqual([{ subject: 'maths', month: '2098-03', score: 1, total: 1 }])
  })
})
