import { describe, expect, it } from 'vitest'
import type { PaperQuestion, PscExamEntity } from '../domain/exam-papers'
import type { ExamPaperRepository, PaperAttemptRow, PaperStart, StoredPaper } from './ports'
import {
  addPaper,
  addPaperQuestion,
  examHref,
  getExamPage,
  getMixedQuiz,
  getPaperQuiz,
  paperFileKey,
  readQuestionsFromFile,
  savePaperProgress,
  startPaper,
  submitPaperQuiz,
  updatePaper,
} from './use-cases'
import type { ReadPaper } from '../domain/paper-reading'

function fakeRepo() {
  const exams: PscExamEntity[] = []
  const papers: StoredPaper[] = []
  const questions: PaperQuestion[] = []
  const attempts: PaperAttemptRow[] = []
  const starts: PaperStart[] = []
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
      return papers.filter((p) => p.examId === examId && (includeDrafts || p.published)).map((p) => ({ ...p, questionCount: questions.filter((q) => q.paperId === p.id && !q.deleted).length, cancelledCount: 0 }))
    },
    async findPaper(pid) {
      return papers.find((p) => p.id === pid) ?? null
    },
    async addPaper(data) {
      const p: StoredPaper = { id: id('p'), examId: data.examId, year: data.year, title: data.title, source: data.source, published: false, filename: null, contentType: null, storageKey: null, bytes: null, durationMinutes: data.durationMinutes ?? null, pscCode: data.pscCode ?? null, keyStorageKey: null, keyFilename: null, createdAt: new Date(n) }
      papers.push(p)
      return p
    },
    async updatePaper(pid, data) {
      Object.assign(papers.find((p) => p.id === pid)!, data)
    },
    async setPaperFile(pid, file) {
      Object.assign(papers.find((p) => p.id === pid)!, file)
    },
    async setKeyFile(pid, file) {
      Object.assign(papers.find((p) => p.id === pid)!, file)
    },
    async importedCodes(codes) {
      return codes.filter((c) => papers.some((p) => p.pscCode === c))
    },
    async rejectedCodes() {
      return []
    },
    async recordRejected() {},
    async deletePaper(pid) {
      papers.splice(papers.findIndex((p) => p.id === pid), 1)
    },
    async listQuestions(paperId) {
      return questions.filter((q) => q.paperId === paperId)
    },
    async listPublishedQuestions(examId) {
      return questions.filter((q) => !q.deleted && papers.some((p) => p.id === q.paperId && p.examId === examId && p.published))
    },
    async addQuestions(paperId, qs) {
      qs.forEach((q) => questions.push({ ...q, number: q.number ?? null, deleted: q.deleted ?? false, id: id('q'), paperId, position: questions.length }))
      return qs.length
    },
    async updateQuestion(owner, id, data) {
      return !!questions.filter((q) => q.id === id && q.paperId === owner).map((q) => Object.assign(q, data))[0]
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
    async findStart(paperId, appUserId) {
      return starts.find((s) => s.paperId === paperId && s.appUserId === appUserId) ?? null
    },
    async createStart(data) {
      const s = { ...data, id: id('s'), answers: [] }
      starts.push(s)
      return s
    },
    async saveStartAnswers(startId, answers) {
      starts.find((s) => s.id === startId)!.answers = answers
    },
    async deleteStart(startId) {
      const i = starts.findIndex((s) => s.id === startId)
      if (i >= 0) starts.splice(i, 1)
    },
    async closeStart(startId, data) {
      const i = starts.findIndex((s) => s.id === startId)
      if (i < 0) return false
      starts.splice(i, 1)
      attempts.push({ ...data, id: id('a'), createdAt: new Date() })
      return true
    },
  }
  return { repo, attempts, papers, starts }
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

  const read = (questions: [text: string, correct: number | null, number?: number][], cover: Partial<ReadPaper> = {}): ReadPaper => ({
    questions: questions.map(([text, correct_index, number]) => ({ text, options: ['a', 'b', 'c', 'd'], correct_index, explanation: null, number: number ?? null })),
    duration_minutes: null,
    paper_code: null,
    booklet_code: null,
    ...cover,
  })
  const reader = (r: ReadPaper) => ({ read: async () => r })
  const file = async () => ({ fileName: 'p.pdf', contentType: 'application/pdf', bytes: new Uint8Array() })
  const noKey = async () => null

  it('adds the AI’s copy of the paper without repeating questions already there', async () => {
    const { repo, paper } = await setUp()
    const out = await readQuestionsFromFile(repo, reader(read([['One?', 0], ['Three?', 3], ['Unsure?', null]])), file, noKey, paper.id, 'staff1')
    expect(out).toMatchObject({ added: 1, skipped: 2 })
    expect((await repo.listQuestions(paper.id)).map((x) => x.text)).toEqual(['One?', 'Two?', 'Three?'])
  })

  it('asks for a file before reading one', async () => {
    const { repo, paper } = await setUp()
    await expect(readQuestionsFromFile(repo, reader(read([])), async () => null, noKey, paper.id, null)).rejects.toThrow(/upload the paper/)
  })

  const keyText = 'FINAL ANSWER KEY Question Paper Code:85-26 M\nA B C D\n1 C A A A\n2 X A A A'

  async function keyed() {
    const f = fakeRepo()
    const { paper } = await addPaper(f.repo, { examName: 'VFA', year: 2026 }, null, 2026)
    await f.repo.setKeyFile(paper.id, { keyStorageKey: 'k', keyFilename: 'key.pdf' })
    return { ...f, paper }
  }

  it('reads the answers from the uploaded key, and the time limit from the cover', async () => {
    const { repo, paper, papers } = await keyed()
    const cover = { duration_minutes: 90, paper_code: '85/26-M', booklet_code: 'A' }
    await readQuestionsFromFile(repo, reader(read([['Q1', null, 1], ['Q2', null, 2]], cover)), file, async () => keyText, paper.id, null)
    expect(await repo.listQuestions(paper.id)).toEqual([expect.objectContaining({ correctIndex: 2, deleted: false }), expect.objectContaining({ deleted: true })])
    expect(papers[0].durationMinutes).toBe(90)
  })

  it('refuses a key for another paper, a provisional one, or an unknown booklet', async () => {
    const { repo, paper } = await keyed()
    const run = (cover: Partial<ReadPaper>, text = keyText) => readQuestionsFromFile(repo, reader(read([['Q1', null, 1]], cover)), file, async () => text, paper.id, null)
    await expect(run({ paper_code: '90/26', booklet_code: 'A' })).rejects.toThrow(/but this is paper 90\/26/)
    await expect(run({ booklet_code: 'A' }, keyText.replace('FINAL', 'PROVISIONAL'))).rejects.toThrow(/not the Final/)
    await expect(run({})).rejects.toThrow(/booklet letter/)
  })

  async function timed() {
    const f = await setUp()
    await updatePaper(f.repo, f.paper.id, { published: true, durationMinutes: 90 }, 2026)
    return f
  }
  const t0 = new Date('2026-12-15T10:00:00Z')
  const after = (s: number) => new Date(t0.getTime() + s * 1000)

  it('keeps the clock on the server: going on does not reset it', async () => {
    const { repo, paper } = await timed()
    const first = await startPaper(repo, 'ldc', paper.id, 'u1', t0)
    expect(first.secondsLeft).toBe(5400)
    await savePaperProgress(repo, 'ldc', paper.id, 'u1', [0, null], after(100))
    expect(await startPaper(repo, 'ldc', paper.id, 'u1', after(600))).toEqual({ startId: first.startId, secondsLeft: 4800, answers: [0, null] })
  })

  it('marks what arrives in time, once', async () => {
    const { repo, paper, attempts } = await timed()
    await expect(submitPaperQuiz(repo, 'ldc', 'u1', { paperId: paper.id, answers: [0, 1] }, t0)).rejects.toThrow(/start it/)
    await startPaper(repo, 'ldc', paper.id, 'u1', t0)
    expect(await submitPaperQuiz(repo, 'ldc', 'u1', { paperId: paper.id, answers: [0, 1] }, after(5400))).toMatchObject({ correct: 2, late: false })
    await expect(submitPaperQuiz(repo, 'ldc', 'u1', { paperId: paper.id, answers: [0, 1] }, after(5401))).rejects.toThrow(/start it/)
    expect(attempts).toHaveLength(1)
  })

  it('marks only the saved answers when the hand-in is late, and takes no more saves', async () => {
    const { repo, paper } = await timed()
    await startPaper(repo, 'ldc', paper.id, 'u1', t0)
    await savePaperProgress(repo, 'ldc', paper.id, 'u1', [0, null], after(100))
    await expect(savePaperProgress(repo, 'ldc', paper.id, 'u1', [0, 1], after(6000))).rejects.toThrow(/time for this paper is over/)
    expect(await submitPaperQuiz(repo, 'ldc', 'u1', { paperId: paper.id, answers: [0, 1] }, after(6000))).toMatchObject({ correct: 1, unanswered: 1, late: true })
  })

  it('marks an abandoned paper with its saved answers when it is started again', async () => {
    const { repo, paper, attempts } = await timed()
    const first = await startPaper(repo, 'ldc', paper.id, 'u1', t0)
    await savePaperProgress(repo, 'ldc', paper.id, 'u1', [0, null], after(100))
    const next = await startPaper(repo, 'ldc', paper.id, 'u1', after(9000))
    expect(next).toMatchObject({ secondsLeft: 5400, answers: [null, null] })
    expect(next.startId).not.toBe(first.startId)
    expect(attempts).toEqual([expect.objectContaining({ correct: 1 })])
  })

  it('leaves deleted questions out of the paper, its marks and the mixed quiz', async () => {
    const { repo, paper } = await setUp()
    await repo.addQuestions(paper.id, [{ ...q('Gone?'), explanation: null, number: 3, deleted: true }])
    await updatePaper(repo, paper.id, { published: true }, 2026)
    const quiz = await getPaperQuiz(repo, 'ldc', paper.id, 'u1')
    expect(quiz).toMatchObject({ deleted: 1 })
    expect(quiz.questions).toHaveLength(2)
    expect(await submitPaperQuiz(repo, 'ldc', 'u1', { paperId: paper.id, answers: [0, 1] })).toMatchObject({ total: 2, score: 2 })
    expect((await getMixedQuiz(repo, 'ldc', 'u1')).questions).toHaveLength(2)
  })
})
