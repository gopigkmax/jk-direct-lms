import { describe, expect, it } from 'vitest'
import { fingerprint } from '../domain/bilingual'
import type { BankQuestionRow, ProgrammeRepository, QuestionAi, QuestionPatch } from './ports'
import { approveAllQuestions, prepareQuestions, reviewQuestion } from './question-language'

const row = (id: string, extra: Partial<BankQuestionRow> = {}): BankQuestionRow => ({
  id,
  programmeId: 'p1',
  dayNumber: null,
  text: `Question ${id}`,
  options: ['a', 'b', 'c', 'd'],
  correctIndex: 0,
  explanation: null,
  use: null,
  pendingReview: true,
  createdAt: new Date(0),
  ...extra,
})

function setup(bank: BankQuestionRow[], attempts = 0) {
  const repo = {
    findProgramme: async () => ({ id: 'p1' }),
    listBank: async () => bank,
    listDays: async () => [{ dayNumber: 3, title: 'Vaikom', titleMl: null, keyFacts: [] }, { dayNumber: 4, title: 'Day 4', titleMl: null, keyFacts: [] }],
    findExam: async () => ({ id: 'e5', programmeId: 'p1', dayNumber: 5 }),
    listQuestions: async () => bank,
    countExamAttempts: async () => attempts,
    updateQuestion: async (_kind: string, id: string, patch: QuestionPatch) => void Object.assign(bank.find((q) => q.id === id)!, patch),
  }
  return repo as unknown as ProgrammeRepository
}

const ai: QuestionAi = {
  translate: async (qs) => qs.map((q) => ({ text: q.text, options: q.options, explanation: null, ml: { text: `ml ${q.text}`, options: ['ക', 'ഖ', 'ഗ', 'ഘ'], explanation: null }, note: q.text.endsWith('2') ? 'check a name' : null })),
  sort: async (topics, qs) => qs.map((_, i) => (i === 0 ? topics[0].dayNumber : null)),
}

describe('preparing a fresh upload', () => {
  it('sorts and translates, and approves nothing by itself', async () => {
    const bank = [row('q1'), row('q2')]
    const out = await prepareQuestions(setup(bank), ai, 'p1', { kind: 'bank' }, null)
    expect(out).toEqual({ translated: 2, sorted: 1, remaining: 0 })
    expect(bank.map((q) => q.dayNumber)).toEqual([3, null])
    expect(bank.every((q) => q.pendingReview && !q.mlApprovedFor)).toBe(true)
  })
})

describe('a question that failed before', () => {
  it('goes to the back of the queue', async () => {
    const bank = [row('bad', { mlNote: 'not translated: try again' }), ...Array.from({ length: 12 }, (_, i) => row(`q${i + 10}`))]
    const seen: string[] = []
    await prepareQuestions(setup(bank), { ...ai, translate: (qs, actor) => (seen.push(...qs.map((q) => q.text)), ai.translate(qs, actor)) }, 'p1', { kind: 'bank' }, null)
    expect(seen).toHaveLength(12)
    expect(seen).not.toContain('Question bad')
  })
})

describe('approving', () => {
  it('leaves flagged and unsorted questions for a person', async () => {
    const bank = [row('q1'), row('q2'), row('q3')]
    const repo = setup(bank)
    await prepareQuestions(repo, ai, 'p1', { kind: 'bank' }, null)
    expect(await approveAllQuestions(repo, 'p1', { kind: 'bank' })).toEqual({ approved: 1, left: 2 })
    expect(bank[0]).toMatchObject({ pendingReview: false, mlApprovedFor: fingerprint(bank[0]) })
    expect(bank[1].pendingReview).toBe(true)
  })

  it('wants a topic and a whole translation', async () => {
    const bank = [row('q1')]
    const repo = setup(bank)
    await expect(reviewQuestion(repo, 'p1', { kind: 'bank' }, 'q1', { approve: true })).rejects.toThrow(/Malayalam/)
    const ml = { textMl: 'ചോദ്യം', optionsMl: ['ക', 'ഖ', 'ഗ', 'ഘ'] }
    await expect(reviewQuestion(repo, 'p1', { kind: 'bank' }, 'q1', { ...ml, approve: true })).rejects.toThrow(/topic/)
    const item = await reviewQuestion(repo, 'p1', { kind: 'bank' }, 'q1', { ...ml, dayNumber: 3, approve: true })
    expect(item).toMatchObject({ approved: true, pending: false, dayNumber: 3 })
  })

  it('never changes the answer of an exam students have sat', async () => {
    const repo = setup([row('q1', { pendingReview: false })], 2)
    await expect(reviewQuestion(repo, 'p1', { kind: 'exam', examId: 'e5' }, 'q1', { correctIndex: 1 })).rejects.toThrow(/already sat/)
  })
})
