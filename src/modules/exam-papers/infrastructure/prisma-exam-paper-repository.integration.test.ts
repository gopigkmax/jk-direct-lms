import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { addPaper, addPaperQuestion, getExamPage, getMixedQuiz, submitPaperQuiz, updatePaper } from '../application/use-cases'
import { examPaperRepository as repo } from './prisma-exam-paper-repository'

/** Real Postgres round trip for previous year papers. Skipped unless RUN_DB_TESTS=1. */
const runDb = process.env.RUN_DB_TESTS === '1'
const NAME = `Integration Exam ${Date.now()}`

describe.skipIf(!runDb)('PrismaExamPaperRepository (integration)', () => {
  afterAll(async () => {
    await prisma.pscExam.deleteMany({ where: { name: NAME } })
  })

  it('adds a paper with questions, publishes it, and marks paper and mixed quizzes', { timeout: 60_000 }, async () => {
    const { exam, paper } = await addPaper(repo, { examName: NAME, year: 2024, source: 'Kerala PSC' }, null, 2026)
    await addPaperQuestion(repo, paper.id, { text: 'Capital of Kerala?', options: ['Kochi', 'Thiruvananthapuram', 'Kozhikode', 'Thrissur'], correctIndex: 1, explanation: 'Since 1956.' })
    await addPaperQuestion(repo, paper.id, { text: 'Longest river in Kerala?', options: ['Periyar', 'Bharathapuzha', 'Pamba', 'Chaliyar'], correctIndex: 0 })
    expect((await getExamPage(repo, exam.key, { canManage: false, appUserId: 'it-user' }, null)).papers).toHaveLength(0)

    await updatePaper(repo, paper.id, { published: true }, 2026)
    const result = await submitPaperQuiz(repo, exam.key, 'it-user', { paperId: paper.id, answers: [1, 2] })
    expect(result).toMatchObject({ correct: 1, wrong: 1, total: 2 })

    const mixed = await getMixedQuiz(repo, exam.key, 'it-user')
    expect(mixed.questions).toHaveLength(2)
    const mixedResult = await submitPaperQuiz(repo, exam.key, 'it-user', { questionIds: mixed.questions.map((q) => q.id), answers: [null, null] })
    expect(mixedResult.unanswered).toBe(2)

    const page = await getExamPage(repo, exam.key, { canManage: false, appUserId: 'it-user' }, null)
    expect(page.papers[0]).toMatchObject({ questionCount: 2, tries: 1, best: 34 })
    expect(page.attempts.map((a) => a.label)).toEqual(['Mixed from all years', `${NAME} 2024`])
    expect(page.mixedAvailable).toBe(2)
  })
})
