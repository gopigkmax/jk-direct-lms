import { describe, expect, it } from 'vitest'
import type { QuizAttemptRow, QuizGenerator, QuizQuestionRow, StoredSubjectNote, SubjectRepository } from './ports'
import {
  addQuizQuestion,
  addTextNote,
  createQuiz,
  deletePracticeQuiz,
  deleteQuiz,
  generateQuizFromNote,
  getPracticeQuizzes,
  getQuizToEdit,
  getQuizToTake,
  quizMode,
  getSubjectQuizzes,
  listSubjectCards,
  registerNoteFile,
  submitQuiz,
  updateQuiz,
} from './use-cases'
import { PRACTICE_DAILY_LIMIT } from '../domain/quiz-generation'
import { SUBJECTS, SubjectConflictError, SubjectNotFoundError, SubjectValidationError, type SubjectQuizEntity } from '../domain/subjects'

function fakeRepo() {
  const notes: StoredSubjectNote[] = []
  const quizzes: (SubjectQuizEntity & { createdAt: Date })[] = []
  const questions: QuizQuestionRow[] = []
  const attempts: QuizAttemptRow[] = []
  let n = 0
  const id = () => `id${++n}`
  const repo: SubjectRepository = {
    async countBySubject(includeDrafts) {
      const m = new Map<string, { notes: number; quizzes: number }>()
      for (const s of SUBJECTS) {
        const c = { notes: notes.filter((x) => x.subjectKey === s.key).length, quizzes: quizzes.filter((q) => q.subjectKey === s.key && q.kind === 'staff' && (includeDrafts || q.published)).length }
        if (c.notes || c.quizzes) m.set(s.key, c)
      }
      return m
    },
    async listNotes(k) {
      return notes.filter((x) => x.subjectKey === k)
    },
    async findNote(nid) {
      return notes.find((x) => x.id === nid) ?? null
    },
    async addNote(d) {
      const row = { ...d, id: id(), createdAt: new Date() }
      notes.push(row)
      return row
    },
    async deleteNote(nid) {
      notes.splice(notes.findIndex((x) => x.id === nid), 1)
    },
    async listQuizzes(k, drafts) {
      return quizzes.filter((q) => q.subjectKey === k && q.kind === 'staff' && (drafts || q.published)).map((q) => ({ ...q, questionCount: questions.filter((x) => x.quizId === q.id).length }))
    },
    async findQuiz(qid) {
      return quizzes.find((q) => q.id === qid) ?? null
    },
    async createQuiz(k, title) {
      const q = { id: id(), subjectKey: k, title, published: false, kind: 'staff' as const, ownerId: null, generated: false, sourceNoteId: null, createdAt: new Date() }
      quizzes.push(q)
      return q
    },
    async createGeneratedQuiz(d, qs) {
      const q = { ...d, id: id(), generated: true, createdAt: new Date() }
      quizzes.push(q)
      for (const x of qs) questions.push({ ...x, id: id(), quizId: q.id, position: questions.length })
      return q
    },
    async listPracticeQuizzes(owner, k) {
      return quizzes.filter((q) => q.kind === 'practice' && q.ownerId === owner && q.subjectKey === k).map((q) => ({ ...q, questionCount: questions.filter((x) => x.quizId === q.id).length }))
    },
    async countPracticeSince(owner, since) {
      return quizzes.filter((q) => q.kind === 'practice' && q.ownerId === owner && q.createdAt >= since).length
    },
    async quizzesFromNote(noteId, owner) {
      const mine = quizzes.filter((q) => q.sourceNoteId === noteId && (owner ? q.kind === 'practice' && q.ownerId === owner : q.kind === 'staff'))
      return { count: mine.length, questionTexts: questions.filter((x) => mine.some((q) => q.id === x.quizId)).map((x) => x.text) }
    },
    async updateQuiz(qid, d) {
      Object.assign(quizzes.find((q) => q.id === qid)!, d)
    },
    async deleteQuiz(qid) {
      quizzes.splice(quizzes.findIndex((q) => q.id === qid), 1)
    },
    async listQuestions(qid) {
      return questions.filter((x) => x.quizId === qid)
    },
    async addQuestion(qid, d) {
      const q = { ...d, id: id(), quizId: qid, position: questions.length }
      questions.push(q)
      return q
    },
    async updateQuestion(owner, id, data) {
      return !!questions.filter((q) => q.id === id && q.quizId === owner).map((q) => Object.assign(q, data))[0]
    },
    async deleteQuestion(qid, xid) {
      const i = questions.findIndex((x) => x.id === xid && x.quizId === qid)
      if (i < 0) return false
      questions.splice(i, 1)
      return true
    },
    async listAttempts(ids, uid) {
      return attempts.filter((a) => ids.includes(a.quizId) && (!uid || a.appUserId === uid))
    },
    async saveAttempt(d) {
      const a = { ...d, id: id(), createdAt: new Date() }
      attempts.push(a)
      return a
    },
  }
  return repo
}

async function quizWithTwo(repo: SubjectRepository) {
  const quiz = await createQuiz(repo, 'constitution', { title: 'Fundamental rights' })
  await addQuizQuestion(repo, quiz.id, { text: 'Article for equality before law?', options: ['14', '19', '21'], correctIndex: 0 })
  await addQuizQuestion(repo, quiz.id, { text: 'Right to life is under?', options: ['19', '21'], correctIndex: 1 })
  return quiz
}

describe('subjects', () => {
  it('lists every subject with its counts, drafts only for staff', async () => {
    const repo = fakeRepo()
    await addTextNote(repo, 'constitution', { title: 'Preamble', body: 'We, the people…' }, null)
    await quizWithTwo(repo)
    const staff = await listSubjectCards(repo, { canManage: true, appUserId: null })
    expect(staff).toHaveLength(SUBJECTS.length)
    expect(staff.find((s) => s.key === 'constitution')).toMatchObject({ notes: 1, quizzes: 1 })
    const student = await listSubjectCards(repo, { canManage: false, appUserId: 'anu' })
    expect(student.find((s) => s.key === 'constitution')).toMatchObject({ notes: 1, quizzes: 0 })
  })

  it('refuses an unknown subject and an upload outside its folder', async () => {
    const repo = fakeRepo()
    await expect(addTextNote(repo, 'astrology', { title: 'x', body: 'y' }, null)).rejects.toThrow(SubjectNotFoundError)
    await expect(registerNoteFile(repo, 'physics', { storageKey: 'subjects/chemistry/notes/a.pdf', filename: 'a.pdf', contentType: 'application/pdf', bytes: 9, pageCount: 2 }, null)).rejects.toThrow(SubjectValidationError)
    const note = await registerNoteFile(repo, 'physics', { storageKey: 'subjects/physics/notes/Laws of motion.pdf', filename: 'Laws of motion.pdf', contentType: 'application/pdf', bytes: 9, pageCount: 4 }, null)
    expect(note.title).toBe('Laws of motion')
  })
})

describe('quizzes', () => {
  it('needs a question before publishing, and hides drafts from students', async () => {
    const repo = fakeRepo()
    const empty = await createQuiz(repo, 'physics', { title: 'Units' })
    await expect(updateQuiz(repo, empty.id, { published: true })).rejects.toThrow(SubjectValidationError)
    const quiz = await quizWithTwo(repo)
    await expect(getQuizToTake(repo, 'constitution', quiz.id, 'anu')).rejects.toThrow(SubjectNotFoundError)
    await updateQuiz(repo, quiz.id, { published: true })
    const view = await getQuizToTake(repo, 'constitution', quiz.id, 'anu')
    expect(view.questions).toHaveLength(2)
    expect(JSON.stringify(view.questions)).not.toContain('correctIndex')
  })

  it('marks PSC-style, keeps every try, and reports the best', async () => {
    const repo = fakeRepo()
    const quiz = await quizWithTwo(repo)
    await updateQuiz(repo, quiz.id, { published: true })
    expect(await submitQuiz(repo, 'constitution', quiz.id, 'anu', [0, 0])).toMatchObject({ correct: 1, wrong: 1, score: 0.67 })
    await submitQuiz(repo, 'constitution', quiz.id, 'anu', [0, 1])
    const { quizzes } = await getSubjectQuizzes(repo, 'constitution', { canManage: false, appUserId: 'anu' })
    expect(quizzes[0]).toMatchObject({ best: 100, tries: 2 })
    await expect(addQuizQuestion(repo, quiz.id, { text: 'More?', options: ['a', 'b'], correctIndex: 0 })).rejects.toThrow(SubjectConflictError)
  })
})

function fakeGenerator(n = 3) {
  const calls: { avoid: string[]; hasFile: boolean; body: string | null }[] = []
  let round = 0
  const gen: QuizGenerator = {
    async generate(input) {
      calls.push({ avoid: input.avoid, hasFile: !!input.file, body: input.body })
      round++
      return Array.from({ length: n }, (_, i) => ({ text: `Round ${round} question ${i + 1}?`, options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: null }))
    },
  }
  return { gen, calls }
}
const noFile = async () => null
const now = new Date()

describe('AI-generated quizzes', () => {
  it('staff get an unpublished draft from typed notes, and later sets avoid earlier questions', async () => {
    const repo = fakeRepo()
    const note = await addTextNote(repo, 'constitution', { title: 'Fundamental rights', body: 'Articles 12–35…' }, null)
    const { gen, calls } = fakeGenerator()
    const draft = await generateQuizFromNote(repo, gen, noFile, { noteId: note.id, kind: 'staff', appUserId: 'staff1', options: {}, now })
    expect(draft).toMatchObject({ published: false, kind: 'staff', generated: true, title: 'Fundamental rights', questionCount: 3 })
    expect(calls[0]).toMatchObject({ body: 'Articles 12–35…', hasFile: false, avoid: [] })
    const second = await generateQuizFromNote(repo, gen, noFile, { noteId: note.id, kind: 'staff', appUserId: 'staff1', options: {}, now })
    expect(second.title).toBe('Fundamental rights · set 2')
    expect(calls[1].avoid).toHaveLength(3)
    // Students can't see the draft until it is published.
    await expect(getQuizToTake(repo, 'constitution', draft.id, 'anu')).rejects.toThrow(SubjectNotFoundError)
    expect((await getQuizToEdit(repo, 'constitution', draft.id)).questions).toHaveLength(3)
  })

  it('a practice quiz is ready at once, private to its owner, and out of the subject list', async () => {
    const repo = fakeRepo()
    const note = await addTextNote(repo, 'physics', { title: 'Units', body: 'SI units…' }, null)
    const { gen } = fakeGenerator()
    const quiz = await generateQuizFromNote(repo, gen, noFile, { noteId: note.id, kind: 'practice', appUserId: 'anu', options: { count: 5 }, now })
    expect(quiz).toMatchObject({ published: true, kind: 'practice', ownerId: 'anu', title: 'Practice · Units' })
    expect((await getQuizToTake(repo, 'physics', quiz.id, 'anu')).questions).toHaveLength(3)
    await expect(getQuizToTake(repo, 'physics', quiz.id, 'binu')).rejects.toThrow(SubjectNotFoundError)
    // Staff can't open, edit or delete it either.
    await expect(quizMode(repo, 'physics', quiz.id, { canManage: true, appUserId: 'staff1' })).rejects.toThrow(SubjectNotFoundError)
    await expect(getQuizToEdit(repo, 'physics', quiz.id)).rejects.toThrow(SubjectNotFoundError)
    await expect(deleteQuiz(repo, quiz.id)).rejects.toThrow(SubjectNotFoundError)
    await expect(addQuizQuestion(repo, quiz.id, { text: 'x?', options: ['a', 'b'], correctIndex: 0 })).rejects.toThrow(SubjectNotFoundError)
    expect(await quizMode(repo, 'physics', quiz.id, { canManage: false, appUserId: 'anu' })).toBe('take')
    expect((await getSubjectQuizzes(repo, 'physics', { canManage: true, appUserId: null })).quizzes).toHaveLength(0)
    await submitQuiz(repo, 'physics', quiz.id, 'anu', [0, 0, 1])
    const mine = await getPracticeQuizzes(repo, 'physics', 'anu', now)
    expect(mine.quizzes[0]).toMatchObject({ tries: 1, best: 56 })
    expect(mine.leftToday).toBe(PRACTICE_DAILY_LIMIT - 1)
    await expect(deletePracticeQuiz(repo, quiz.id, 'binu')).rejects.toThrow(SubjectNotFoundError)
    await deletePracticeQuiz(repo, quiz.id, 'anu')
    expect((await getPracticeQuizzes(repo, 'physics', 'anu', now)).quizzes).toHaveLength(0)
  })

  it('caps practice quizzes per day', async () => {
    const repo = fakeRepo()
    const note = await addTextNote(repo, 'physics', { title: 'Units', body: 'SI units…' }, null)
    const { gen } = fakeGenerator()
    for (let i = 0; i < PRACTICE_DAILY_LIMIT; i++) await generateQuizFromNote(repo, gen, noFile, { noteId: note.id, kind: 'practice', appUserId: 'anu', options: {}, now })
    await expect(generateQuizFromNote(repo, gen, noFile, { noteId: note.id, kind: 'practice', appUserId: 'anu', options: {}, now })).rejects.toThrow(SubjectConflictError)
    // Someone else still can.
    await expect(generateQuizFromNote(repo, gen, noFile, { noteId: note.id, kind: 'practice', appUserId: 'binu', options: {}, now })).resolves.toBeTruthy()
  })

  it('refuses an unreadable file and an empty result without saving anything', async () => {
    const repo = fakeRepo()
    const note = await registerNoteFile(repo, 'physics', { storageKey: 'subjects/physics/notes/a.heic', filename: 'a.heic', contentType: 'image/heic', bytes: 9, pageCount: 1 }, null)
    await expect(generateQuizFromNote(repo, fakeGenerator().gen, noFile, { noteId: note.id, kind: 'staff', appUserId: null, options: {}, now })).rejects.toThrow(SubjectValidationError)
    const text = await addTextNote(repo, 'physics', { title: 'Blank', body: '…' }, null)
    await expect(generateQuizFromNote(repo, fakeGenerator(0).gen, noFile, { noteId: text.id, kind: 'staff', appUserId: null, options: {}, now })).rejects.toThrow(SubjectValidationError)
    expect((await getSubjectQuizzes(repo, 'physics', { canManage: true, appUserId: null })).quizzes).toHaveLength(0)
  })
})
