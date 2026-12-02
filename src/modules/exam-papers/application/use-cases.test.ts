import { describe, expect, it } from 'vitest'
import type { PaperQuestion, PscExamEntity } from '../domain/exam-papers'
import type { ExamPaperRepository, PaperAttemptRow, StoredPaper } from './ports'
import {
  addPaper,
  addPaperQuestion,
  examHref,
  getExamPage,
  getMixedQuiz,
  getPaperQuiz,
  paperFileKey,
  readQuestionsFromFile,
  submitPaperQuiz,
  updatePaper,
} from './use-cases'

function fakeRepo() {
  const exams: PscExamEntity[] = []
  const papers: StoredPaper[] = []
  const questions: PaperQuestion[] = []
  const attempts: PaperAttemptRow[] = []
  let n = 0
  const id = (p: string) => `${p}${++n}`
  const repo: ExamPaperRepository = {
    async listExams(includeDrafts) {
      return exams.map((e) => {
        const ps = papers.filter((p) => p.examId === e.id && (includeDrafts || p.published))
        return { ...e, papers: ps.length, questions: questions.filter((q) => ps.some((p) => p.id === q.paperId)).length }
      })
    },
    async findExamByKey(key) {
      return exams.find((e) => e.key === key) ?? null
    },
    async findExamById(eid) {
      return exams.find((e) => e.id === eid) ?? null
    },
    async upsertExam(key, name) {
      const e = { id: id('e'), key, name }
      exams.push(e)
      return e
    },
    async listPapers(examId, includeDrafts) {
      return papers.filter((p) => p.examId === examId && (includeDrafts || p.published)).map((p) => ({ ...p, questionCount: questions.filter((q) => q.paperId === p.id).length }))
    },
    async findPaper(pid) {
      return papers.find((p) => p.id === pid) ?? null
    },
    async addPaper(data) {
      const p: StoredPaper = { id: id('p'), examId: data.examId, year: data.year, title: data.title, source: data.source, published: false, filename: null, contentType: null, storageKey: null, bytes: null, createdAt: new Date(n) }
      papers.push(p)
      return p
    },
    async updatePaper(pid, data) {
      Object.assign(papers.find((p) => p.id === pid)!, data)
    },
    async setPaperFile(pid, file) {
      Object.assign(papers.find((p) => p.id === pid)!, file)
    },
    async deletePaper(pid) {
      papers.splice(papers.findIndex((p) => p.id === pid), 1)
    },
    async listQuestions(paperId) {
      return questions.filter((q) => q.paperId === paperId)
    },
    async listPublishedQuestions(examId) {
      return questions.filter((q) => papers.some((p) => p.id === q.paperId && p.examId === examId && p.published))
    },
    async addQuestions(paperId, qs) {
      qs.forEach((q) => questions.push({ ...q, id: id('q'), paperId, position: questions.length }))
      return qs.length
    },
    async deleteQuestion(paperId, qid) {
      const i = questions.findIndex((q) => q.id === qid && q.paperId === paperId)
      if (i < 0) return false
      questions.splice(i, 1)
      return true
    },
    async listAttempts(examId, appUserId) {
      return attempts.filter((a) => a.examId === examId && a.appUserId === appUserId).reverse()
    },
    async saveAttempt(data) {
      const a = { ...data, id: id('a'), createdAt: new Date() }
      attempts.push(a)
      return a
    },
  }
  return { repo, attempts, papers }
}

const q = (text: string, correctIndex = 0) => ({ text, options: ['a', 'b', 'c', 'd'], correctIndex })

async function setUp() {
  const f = fakeRepo()
  const { paper } = await addPaper(f.repo, { examName: 'LDC', year: 2024 }, 'staff1', 2026)
  await addPaperQuestion(f.repo, paper.id, q('One?', 0))
  await addPaperQuestion(f.repo, paper.id, q('Two?', 1))
  return { ...f, paper }
}

describe('exam papers', () => {
  it('links Home’s next exam to its papers by name', () => {
    expect(examHref('LDC')).toBe('/exams/ldc')
    expect(examHref('  ')).toBeNull()
  })

  it('keeps drafts from students and shows them to staff', async () => {
    const { repo, paper } = await setUp()
    expect((await getExamPage(repo, 'ldc', { canManage: false, appUserId: 'u1' }, null)).papers).toHaveLength(0)
    expect((await getExamPage(repo, 'ldc', { canManage: true, appUserId: null }, null)).papers).toHaveLength(1)
    await expect(getPaperQuiz(repo, 'ldc', paper.id, 'u1')).rejects.toThrow(/not found/)
    await expect(paperFileKey(repo, paper.id, false)).rejects.toThrow(/not found/)
  })

  it('opens an exam with no papers yet under the dated exam’s name', async () => {
    const { repo } = fakeRepo()
    const page = await getExamPage(repo, 'vfa', { canManage: false, appUserId: 'u1' }, 'Village Field Assistant')
    expect(page).toMatchObject({ exam: null, name: 'Village Field Assistant', papers: [] })
  })

  it('reuses the exam when a second paper is added under the same name', async () => {
    const { repo, paper } = await setUp()
    const second = await addPaper(repo, { examName: 'ldc', year: 2022 }, null, 2026)
    expect(second.exam.id).toBe(paper.examId)
    expect(second.paper.title).toBe('LDC 2022')
  })

  it('will not publish an empty paper', async () => {
    const { repo } = fakeRepo()
    const { paper } = await addPaper(repo, { examName: 'LDC', year: 2024 }, null, 2026)
    await expect(updatePaper(repo, paper.id, { published: true }, 2026)).rejects.toThrow(/before publishing/)
  })

  it('marks a paper quiz, saves the attempt and reports the best score', async () => {
    const { repo, paper, attempts } = await setUp()
    await updatePaper(repo, paper.id, { published: true }, 2026)
    const quiz = await getPaperQuiz(repo, 'ldc', paper.id, 'u1')
    expect(quiz.questions[0]).toEqual({ id: expect.any(String), text: 'One?', options: ['a', 'b', 'c', 'd'] })
    const result = await submitPaperQuiz(repo, 'ldc', 'u1', { paperId: paper.id, answers: [0, 2] })
    expect(result).toMatchObject({ correct: 1, wrong: 1, score: 0.67, total: 2 })
    expect(result.review[1]).toMatchObject({ correctIndex: 1, chosen: 2 })
    expect(attempts[0]).toMatchObject({ paperId: paper.id, appUserId: 'u1', answers: [0, 2] })
    const page = await getExamPage(repo, 'ldc', { canManage: false, appUserId: 'u1' }, null)
    expect(page.papers[0]).toMatchObject({ best: 34, tries: 1 })
    expect(page.attempts[0]).toMatchObject({ label: 'LDC 2024', pct: 34 })
  })

  it('builds and marks a mixed quiz only from published questions', async () => {
    const { repo, paper } = await setUp()
    await updatePaper(repo, paper.id, { published: true }, 2026)
    const draft = await addPaper(repo, { examName: 'LDC', year: 2023 }, null, 2026)
    await addPaperQuestion(repo, draft.paper.id, q('Hidden?'))
    const mixed = await getMixedQuiz(repo, 'ldc', 'u1', () => 0)
    expect(mixed.questions.map((x) => x.text).sort()).toEqual(['One?', 'Two?'])
    const ids = mixed.questions.map((x) => x.id)
    const result = await submitPaperQuiz(repo, 'ldc', 'u1', { questionIds: ids, answers: [null, null] })
    expect(result.unanswered).toBe(2)
    const hidden = (await repo.listQuestions(draft.paper.id))[0].id
    await expect(submitPaperQuiz(repo, 'ldc', 'u1', { questionIds: [hidden], answers: [0] })).rejects.toThrow(/start it again/)
  })

  it('adds the AI’s copy of the paper without repeating questions already there', async () => {
    const { repo, paper } = await setUp()
    await repo.setPaperFile(paper.id, { storageKey: 'k', filename: 'p.pdf', contentType: 'application/pdf', bytes: 10 })
    const reader = { read: async () => ({ questions: [{ ...q('One?'), correct_index: 0, explanation: null }, { text: 'Three?', options: ['w', 'x', 'y', 'z'], correct_index: 3, explanation: 'Because.' }, { text: 'Unsure?', options: ['w', 'x', 'y', 'z'], correct_index: null, explanation: null }] }) }
    const out = await readQuestionsFromFile(repo, reader, async () => ({ filename: 'p.pdf', contentType: 'application/pdf', data: new Uint8Array() }) as never, paper.id, 'staff1')
    expect(out).toMatchObject({ added: 1, skipped: 2 })
    expect((await repo.listQuestions(paper.id)).map((x) => x.text)).toEqual(['One?', 'Two?', 'Three?'])
  })

  it('asks for a file before reading one', async () => {
    const { repo, paper } = await setUp()
    await expect(readQuestionsFromFile(repo, { read: async () => ({ questions: [] }) }, async () => null, paper.id, null)).rejects.toThrow(/upload the paper/)
  })
})
