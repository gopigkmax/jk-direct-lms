import { describe, expect, it } from 'vitest'
import type { AttemptEntity } from '../domain/mock-test'
import type { TestRepository } from './ports'
import { getMyResult, submitAttempt } from './use-cases'

function fakeRepo() {
  const attempts: AttemptEntity[] = []
  const repo = {
    findTest: async () => ({ id: 't1' }),
    listQuestions: async () => [{ id: 'q1', testId: 't1', position: 0, text: 'Q', options: ['a', 'b'], correctIndex: 1, explanation: null }],
    saveAttempt: async (data: Omit<AttemptEntity, 'id' | 'createdAt'>) => {
      const attempt = { ...data, id: `a${attempts.length}`, createdAt: new Date(0) } as AttemptEntity
      attempts.push(attempt)
      return attempt
    },
    listAttempts: async (_testId: string, appUserId: string) => attempts.filter((a) => a.appUserId === appUserId),
  } as unknown as TestRepository
  return { repo, attempts }
}

describe('one attempt at a mock test', () => {
  it('refuses a second go and keeps showing the first result', async () => {
    const { repo, attempts } = fakeRepo()
    expect(await getMyResult(repo, 't1', 'u1')).toBeNull()
    await submitAttempt(repo, 't1', 'u1', [1])
    await expect(submitAttempt(repo, 't1', 'u1', [0])).rejects.toThrow(/already taken/)
    expect(attempts).toHaveLength(1)
    expect(await getMyResult(repo, 't1', 'u1')).toMatchObject({ correct: 1, unanswered: 0, review: [{ chosen: 1, correctIndex: 1 }] })
  })

  it('lets the staff who build tests run one again', async () => {
    const { repo, attempts } = fakeRepo()
    await submitAttempt(repo, 't1', 'staff', [1], { canRetake: true })
    await submitAttempt(repo, 't1', 'staff', [0], { canRetake: true })
    expect(attempts).toHaveLength(2)
  })
})
