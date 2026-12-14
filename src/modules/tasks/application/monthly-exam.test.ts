import { beforeEach, describe, expect, it } from 'vitest'
import { addMonthlyMaterial, addMonthlyQuestion, deleteMonthlyExam, getMonthlyExam, saveMonthlyExam, startMonthlyExam, submitMonthlyExam } from './monthly-exam'
import type { MonthlyExamRepository, MonthlyExamSummary, MonthlyQuestionRow } from './ports'

/** One month in memory: enough for the rules of sitting it. */
function fakeRepo() {
  let exam: MonthlyExamSummary | null = null
  const questions: MonthlyQuestionRow[] = []
  const starts = new Map<string, Date>()
  const attempts = new Map<string, { answers: (number | null)[]; score: number; total: number }>()
  const summary = () => exam && { ...exam, questions: questions.length, starts: starts.size, attempts: attempts.size }
  const repo = {
    find: async () => summary(),
    save: async (data) => (exam = { id: 'm1', materials: 0, questions: 0, starts: 0, attempts: 0, ...data }),
    delete: async () => void (exam = null),
    listMaterials: async () => [],
    listQuestions: async () => questions,
    addQuestion: async (examId, data) => {
      const q = { id: `q${questions.length}`, examId, position: questions.length, ...data }
      questions.push(q)
      return q
    },
    startExam: async (_id, user) => starts.get(user) ?? (starts.set(user, now), now),
    findStart: async (_id, user) => starts.get(user) ?? null,
    findAttempt: async (_id, user) => attempts.get(user) ?? null,
    saveAttempt: async (a) => void attempts.set(a.appUserId, a),
  } as Partial<MonthlyExamRepository> as MonthlyExamRepository
  return repo
}

const now = new Date('2026-12-27T05:00:00Z')
const question = { text: 'Capital of Kerala?', options: ['Kochi', 'Thiruvananthapuram'], correctIndex: 1 }

describe('monthly exam use-cases', () => {
  let repo: MonthlyExamRepository
  beforeEach(async () => {
    repo = fakeRepo()
    await saveMonthlyExam(repo, { month: '2026-12', opensOn: '2026-12-27' })
    await addMonthlyQuestion(repo, 'm1', question)
  })

  it('cannot be started before its day', async () => {
    await expect(startMonthlyExam(repo, 'm1', 's1', new Date('2026-12-25T05:00:00Z'))).rejects.toThrow('not open')
  })

  it('shows the questions only once started, without the answers, and marks one attempt', async () => {
    expect((await getMonthlyExam(repo, 'm1', 's1', now)).state).toBe('ready')
    await startMonthlyExam(repo, 'm1', 's1', now)
    const running = await getMonthlyExam(repo, 'm1', 's1', now)
    expect(running.state === 'running' && running.questions).toEqual([{ id: 'q0', text: question.text, options: question.options }])
    expect((await submitMonthlyExam(repo, 'm1', 's1', [1], now)).score).toBe(1)
    await expect(submitMonthlyExam(repo, 'm1', 's1', [1], now)).rejects.toThrow('already')
  })

  it('does not count answers that arrive after the time limit', async () => {
    await startMonthlyExam(repo, 'm1', 's1', now)
    expect((await submitMonthlyExam(repo, 'm1', 's1', [1], new Date(now.getTime() + 40 * 60_000))).correct).toBe(0)
  })

  it('locks the questions and the month once someone has started', async () => {
    await startMonthlyExam(repo, 'm1', 's1', now)
    await expect(addMonthlyQuestion(repo, 'm1', question)).rejects.toThrow('locked')
    await expect(deleteMonthlyExam(repo, 'm1')).rejects.toThrow('cannot be removed')
  })

  it('refuses a file from another month’s folder', async () => {
    await expect(addMonthlyMaterial(repo, 'm1', { storageKey: 'current-affairs/other/materials/x.pdf', contentType: 'application/pdf', bytes: 1 })).rejects.toThrow('does not belong')
  })
})
