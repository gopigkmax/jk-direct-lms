import { describe, expect, it } from 'vitest'
import { addQuestion, getBanner, getTopicExam, startTopicExam, submitTopicExam } from './crash-course'
import type { CrashAttemptRow, CrashCourseRepository, CrashCourseRow, CrashQuestionRow, CrashTopicRow } from './ports'
import { CrashCourseConflictError } from '../domain/crash-course'

function fake(course: Partial<CrashCourseRow> = {}) {
  const state = {
    course: { enabled: true, heading: 'CBA Mains', subtitle: null, examOn: '2026-12-19', clearedAt: null, ...course } as CrashCourseRow,
    questions: [] as CrashQuestionRow[],
    starts: new Map<string, Date>(),
    attempts: [] as (CrashAttemptRow & { appUserId: string })[],
  }
  const topic = (): CrashTopicRow => ({ id: 't1', title: 'Law', durationMinutes: 20, position: 0, questions: state.questions.length, starts: state.starts.size, attempts: state.attempts.length })
  const repo: CrashCourseRepository = {
    getCourse: async () => state.course,
    saveSettings: async () => {},
    listTopics: async () => [topic()],
    findTopic: async (id) => (id === 't1' ? topic() : null),
    createTopic: async () => topic(),
    updateTopic: async () => {},
    deleteTopic: async () => {},
    listQuestions: async () => state.questions,
    addQuestion: async (topicId, d) => {
      const row = { id: `q${state.questions.length}`, topicId, position: state.questions.length, ...d }
      state.questions.push(row)
      return row
    },
    deleteQuestion: async () => true,
    clearQuestions: async () => {
      state.questions = []
      state.course = { ...state.course, clearedAt: new Date(), enabled: false }
    },
    startTopic: async (_t, u) => {
      const d = new Date('2026-12-17T10:00:00Z')
      state.starts.set(u, d)
      return d
    },
    findStart: async (_t, u) => state.starts.get(u) ?? null,
    findAttempt: async (_t, u) => state.attempts.find((a) => a.appUserId === u) ?? null,
    listAttempts: async (u) => state.attempts.filter((a) => a.appUserId === u),
    saveAttempt: async (d) => {
      if (state.attempts.some((a) => a.appUserId === d.appUserId)) throw new CrashCourseConflictError('already')
      state.attempts.push({ ...d })
    },
  }
  return { repo, state }
}

const Q = { text: 'Capital of Kerala?', options: ['Kochi', 'Thiruvananthapuram'], correctIndex: 1 }
const T0 = new Date('2026-12-17T10:00:00Z')
const TODAY = '2026-12-17'

describe('banner', () => {
  it('shows with a countdown while on', async () => {
    const { repo } = fake()
    expect(await getBanner(repo, TODAY)).toEqual({ heading: 'CBA Mains', subtitle: null, countdown: '2 days to go' })
  })
  it('is hidden while off', async () => {
    const { repo } = fake({ enabled: false })
    expect(await getBanner(repo, TODAY)).toBeNull()
  })
  it('hides after the exam night and clears the questions once', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', Q)
    expect(await getBanner(repo, '2026-12-20')).toBeNull()
    expect(state.questions).toHaveLength(0)
    expect(state.course.clearedAt).not.toBeNull()
  })
})

describe('topic exam', () => {
  it('runs start → submit, once, with PSC marking', async () => {
    const { repo } = fake()
    await addQuestion(repo, 't1', Q)
    await addQuestion(repo, 't1', { ...Q, text: 'Capital of India?', options: ['Delhi', 'Mumbai'], correctIndex: 0 })
    expect((await getTopicExam(repo, 't1', 'u1', T0, TODAY)).state).toBe('ready')
    await startTopicExam(repo, 't1', 'u1', T0, TODAY)
    const running = await getTopicExam(repo, 't1', 'u1', T0, TODAY)
    expect(running.state).toBe('running')
    // one right, one wrong: 1 − 1/3
    const result = await submitTopicExam(repo, 't1', 'u1', [1, 1], new Date('2026-12-17T10:05:00Z'))
    expect(result).toMatchObject({ score: 0.67, correct: 1, wrong: 1 })
    await expect(submitTopicExam(repo, 't1', 'u1', [1, 0], new Date('2026-12-17T10:06:00Z'))).rejects.toBeInstanceOf(CrashCourseConflictError)
    expect((await getTopicExam(repo, 't1', 'u1', T0, TODAY)).state).toBe('done')
  })
  it('refuses to start when the course is hidden, and locks questions once someone has started', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', Q)
    await startTopicExam(repo, 't1', 'u1', T0, TODAY)
    await expect(addQuestion(repo, 't1', Q)).rejects.toThrow(/locked/)
    state.course = { ...state.course, enabled: false }
    expect((await getTopicExam(repo, 't1', 'u2', T0, TODAY)).state).toBe('closed')
    await expect(startTopicExam(repo, 't1', 'u2', T0, TODAY)).rejects.toThrow(/not open/)
  })
  it('does not record a score once the questions are cleared', async () => {
    const { repo } = fake()
    await addQuestion(repo, 't1', Q)
    await startTopicExam(repo, 't1', 'u1', T0, TODAY)
    await getBanner(repo, '2026-12-20')
    await expect(submitTopicExam(repo, 't1', 'u1', [1], T0)).rejects.toThrow(/closed/)
  })
  it('keeps the score after the questions are cleared, without a review', async () => {
    const { repo } = fake()
    await addQuestion(repo, 't1', Q)
    await startTopicExam(repo, 't1', 'u1', T0, TODAY)
    await submitTopicExam(repo, 't1', 'u1', [1], T0)
    await getBanner(repo, '2026-12-20')
    const view = await getTopicExam(repo, 't1', 'u1', T0, '2026-12-20')
    expect(view).toMatchObject({ state: 'done', cleared: true, result: { score: 1, total: 1, review: [] } })
  })
})
