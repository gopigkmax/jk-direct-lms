import { beforeEach, describe, expect, it } from 'vitest'
import { addMonthlyMaterial, addMonthlyQuestion, clearMonthlyQuestions, getMonthlyCards, getMonthlyExam, listSubjectExams, publishMonthlyExam, readMonthlyPaper, saveMonthlyPaper, startMonthlyExam, submitMonthlyExam, updateMonthlyExam, updateMonthlyQuestion } from './monthly-exam'
import type { MonthlyExamRepository, MonthlyExamSummary, MonthlyQuestionRow } from './ports'

/** Exams in memory: enough for the rules of setting one up and sitting it. */
function fakeRepo() {
  const exams: MonthlyExamSummary[] = []
  let questions: MonthlyQuestionRow[] = []
  const starts = new Map<string, Date>()
  const attempts = new Map<string, { answers: (number | null)[]; score: number; total: number }>()
  const at = (id: string, user: string) => `${id}|${user}`
  const summary = (e: MonthlyExamSummary) => ({ ...e, questions: questions.filter((q) => q.examId === e.id).length, starts: [...starts.keys()].filter((k) => k.startsWith(`${e.id}|`)).length })
  return {
    list: async () => exams.map(summary),
    find: async (id) => exams.filter((e) => e.id === id).map(summary)[0] ?? null,
    ensure: async (data) => {
      const have = exams.find((e) => e.subject === data.subject && e.month === data.month)
      if (have) return summary(have)
      const e = { id: `m${exams.length + 1}`, materials: 0, questions: 0, starts: 0, attempts: 0, ...data }
      exams.push(e)
      return e
    },
    update: async (id, data) => void Object.assign(exams.find((e) => e.id === id)!, data),
    listMaterials: async () => [],
    listQuestions: async (id) => questions.filter((q) => q.examId === id),
    addQuestions: async (examId, data) => void data.forEach((d) => questions.push({ ...d, id: `q${questions.length}`, examId, position: questions.length })),
    updateQuestion: async (examId, id, data) => !!questions.filter((q) => q.id === id && q.examId === examId).map((q) => Object.assign(q, data))[0],
    clearQuestions: async (examId) => {
      const n = questions.length
      questions = questions.filter((q) => q.examId !== examId)
      return n - questions.length
    },
    startExam: async (id, user) => starts.get(at(id, user)) ?? (starts.set(at(id, user), now), now),
    findStart: async (id, user) => starts.get(at(id, user)) ?? null,
    findAttempt: async (id, user) => attempts.get(at(id, user)) ?? null,
    saveAttempt: async (a) => void attempts.set(at(a.examId, a.appUserId), a),
    listMine: async (user) => [...starts.keys()].filter((k) => k.endsWith(`|${user}`)).map((k) => ({ examId: k.split('|')[0], score: attempts.get(k)?.score ?? null, total: attempts.get(k)?.total ?? null })),
  } as Partial<MonthlyExamRepository> as MonthlyExamRepository
}

const now = new Date('2026-12-27T05:00:00Z')
const question = { text: 'Capital of Kerala?', options: ['Kochi', 'Thiruvananthapuram'], correctIndex: 1 }

describe('monthly exam use-cases', () => {
  let repo: MonthlyExamRepository
  beforeEach(async () => {
    repo = fakeRepo()
    await listSubjectExams(repo, 'maths', '2026-12-27')
    await updateMonthlyExam(repo, 'm1', { opensOn: '2026-12-27', durationMinutes: 30 })
    await addMonthlyQuestion(repo, 'm1', question)
    await publishMonthlyExam(repo, 'm1', true, '2026-12-27')
  })

  it('has this month and the next ready for staff, once', async () => {
    await listSubjectExams(repo, 'maths', '2026-12-27')
    expect((await listSubjectExams(repo, 'maths', '2026-12-27')).map((e) => [e.id, e.month, e.published])).toEqual([['m2', '2027-01', false], ['m1', '2026-12', true]])
    expect(await listSubjectExams(repo, 'vocabulary', '2026-12-27')).toHaveLength(2)
  })

  it('stays out of sight until staff open it, which takes questions and days left', async () => {
    await expect(publishMonthlyExam(repo, 'm2', true, '2026-12-27')).rejects.toThrow('questions first')
    await addMonthlyQuestion(repo, 'm2', question)
    await expect(publishMonthlyExam(repo, 'm2', true, '2027-02-01')).rejects.toThrow('last day has passed')
    expect((await getMonthlyExam(repo, 'm2', 's1', new Date('2027-01-05T05:00:00Z'))).state).toBe('not_ready')
    await expect(startMonthlyExam(repo, 'm2', 's1', new Date('2027-01-05T05:00:00Z'))).rejects.toThrow()
    expect(Object.keys(await getMonthlyCards(repo, 's1', '2026-12-27'))).toEqual(['maths'])
  })

  it('shows a student their marks, then the next month once it is open', async () => {
    await startMonthlyExam(repo, 'm1', 's1', now)
    await submitMonthlyExam(repo, 'm1', 's1', [1], now)
    expect((await getMonthlyCards(repo, 's1', '2026-12-27')).maths).toMatchObject({ exam: { id: 'm1' }, status: 'done', score: { score: 1, total: 1 } })
    await addMonthlyQuestion(repo, 'm2', question)
    await publishMonthlyExam(repo, 'm2', true, '2026-12-27')
    expect((await getMonthlyCards(repo, 's1', '2026-12-27')).maths).toMatchObject({ exam: { id: 'm2' }, status: 'upcoming' })
  })

  it('holds 100 questions and no more', async () => {
    const paper = 'current-affairs/m2/question-paper/p.pdf'
    const four = (i: number) => ({ text: `Question ${i}?`, options: ['a', 'b', 'c', 'd'], correctIndex: 1, explanation: null })
    const { questions } = await readMonthlyPaper(repo, 'm2', paper, async () => ({ questions: Array.from({ length: 120 }, (_, i) => four(i)), skipped: 0 }))
    // Read, but nothing is in the exam until Save.
    expect(await repo.listQuestions('m2')).toHaveLength(0)
    expect((await saveMonthlyPaper(repo, 'm2', paper, questions)).added).toBe(100)
    await expect(addMonthlyQuestion(repo, 'm2', question)).rejects.toThrow('100 questions')
  })

  it('emptied, it closes again; a question can be corrected before anyone starts', async () => {
    await updateMonthlyQuestion(repo, 'm1', 'q0', { ...question, correctIndex: 0 })
    expect((await repo.listQuestions('m1'))[0].correctIndex).toBe(0)
    expect((await clearMonthlyQuestions(repo, 'm1')).removed).toBe(1)
    expect(await repo.find('m1')).toMatchObject({ questions: 0, published: false })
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

  it('locks the questions, and stays open, once someone has started', async () => {
    await startMonthlyExam(repo, 'm1', 's1', now)
    await expect(addMonthlyQuestion(repo, 'm1', question)).rejects.toThrow('locked')
    await expect(updateMonthlyQuestion(repo, 'm1', 'q0', question)).rejects.toThrow('locked')
    await expect(clearMonthlyQuestions(repo, 'm1')).rejects.toThrow('locked')
    await expect(publishMonthlyExam(repo, 'm1', false, '2026-12-27')).rejects.toThrow('stays open')
  })

  it('refuses a file from another month’s folder', async () => {
    await expect(addMonthlyMaterial(repo, 'm1', { storageKey: 'current-affairs/other/materials/x.pdf', contentType: 'application/pdf', bytes: 1 })).rejects.toThrow('does not belong')
  })
})
