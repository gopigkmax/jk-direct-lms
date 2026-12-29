import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { examTranslationRepository as repo } from './prisma-exam-translation-repository'
import { monthlyExamRepository } from './prisma-monthly-exam-repository'

/** Real Postgres round trip, in a far-off month it removes again. Skipped unless RUN_DB_TESTS=1. */
describe.skipIf(process.env.RUN_DB_TESTS !== '1')('exam translation (integration)', () => {
  const month = '2097-05'
  afterAll(async () => {
    await prisma.monthlyExam.deleteMany({ where: { month } })
  })

  it('finds current affairs questions but not vocabulary, and drops a translation the question outgrew', { timeout: 60_000 }, async () => {
    const question = { text: `Q ${Date.now()}`, options: ['a', 'b'], correctIndex: 0, explanation: null }
    const make = async (subject: 'current_affairs' | 'vocabulary') => {
      const exam = await monthlyExamRepository.ensure({ subject, month, opensOn: `${month}-01`, closesOn: `${month}-31`, durationMinutes: 90, published: false })
      await monthlyExamRepository.addQuestions(exam.id, [question])
      return exam.id
    }
    const [affairs, vocabulary] = [await make('current_affairs'), await make('vocabulary')]
    const ids = async (id: string) => (await monthlyExamRepository.listQuestions(id)).map((q) => q.id)
    const find = async () => (await repo.listWaiting(`${month}-02`, ['current_affairs'])).filter((q) => q.text === question.text)
    const waiting = await find()
    expect(waiting.map((q) => q.id)).toEqual(await ids(affairs))
    expect(waiting.map((q) => q.id)).not.toContain((await ids(vocabulary))[0])
    expect((await repo.listWaiting('2097-06-01', ['current_affairs'])).some((q) => q.text === question.text)).toBe(false)

    const ml = { textMl: 'മ', optionsMl: ['അ', 'ആ'], explanationMl: null, mlNote: null }
    await repo.save({ ...waiting[0], text: 'an older wording' }, ml)
    expect(await find()).toHaveLength(1)
    await repo.save(waiting[0], ml)
    expect(await find()).toHaveLength(0)
    // A corrected question waits for its Malayalam again.
    await monthlyExamRepository.updateQuestion(affairs, waiting[0].id, question)
    expect(await find()).toHaveLength(1)
  })
})
