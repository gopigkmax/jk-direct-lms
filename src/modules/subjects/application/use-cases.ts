import { normalizeNewQuestion, scoreAttempt } from '@/modules/tests/domain/mock-test'
import type { NoteFileLoader, QuizAttemptRow, QuizGenerator, QuizQuestionRow, StoredSubjectNote, SubjectRepository } from './ports'
import {
  PRACTICE_DAILY_LIMIT,
  assertPracticeAllowance,
  generatedQuizTitle,
  normalizeGenerateRequest,
  startOfIstDay,
  type QuizKind,
} from '../domain/quiz-generation'
import {
  SUBJECTS,
  SubjectConflictError,
  SubjectNotFoundError,
  SubjectValidationError,
  findSubject,
  normalizeBody,
  normalizeTitle,
  pct,
  type SubjectDef,
  type SubjectQuizEntity,
} from '../domain/subjects'

function subjectOrThrow(key: string): SubjectDef {
  const s = findSubject(key)
  if (!s) throw new SubjectNotFoundError('subject')
  return s
}

// ── the subject list ─────────────────────────────────────────────────────────

export interface SubjectCard extends SubjectDef {
  notes: number
  quizzes: number
  /** Students: quizzes they have taken at least once, and their average best score. */
  taken: number
  bestAvg: number | null
}

export async function listSubjectCards(repo: SubjectRepository, who: { canManage: boolean; appUserId: string | null }): Promise<SubjectCard[]> {
  const counts = await repo.countBySubject(who.canManage)
  let bestBySubject = new Map<string, number[]>()
  if (!who.canManage && who.appUserId) {
    const quizzes = (await Promise.all(SUBJECTS.map((s) => repo.listQuizzes(s.key, false)))).flat()
    const attempts = await repo.listAttempts(quizzes.map((q) => q.id), who.appUserId)
    const best = new Map<string, number>()
    for (const a of attempts) best.set(a.quizId, Math.max(best.get(a.quizId) ?? 0, pct(a.score, a.total)))
    bestBySubject = new Map()
    for (const q of quizzes) {
      const b = best.get(q.id)
      if (b === undefined) continue
      bestBySubject.set(q.subjectKey, [...(bestBySubject.get(q.subjectKey) ?? []), b])
    }
  }
  return SUBJECTS.map((s) => {
    const c = counts.get(s.key) ?? { notes: 0, quizzes: 0 }
    const bests = bestBySubject.get(s.key) ?? []
    return { ...s, notes: c.notes, quizzes: c.quizzes, taken: bests.length, bestAvg: bests.length ? Math.round(bests.reduce((a, b) => a + b, 0) / bests.length) : null }
  })
}

// ── notes ────────────────────────────────────────────────────────────────────

export async function getSubjectNotes(repo: SubjectRepository, key: string) {
  const subject = subjectOrThrow(key)
  return { subject, notes: await repo.listNotes(key) }
}

export async function getNote(repo: SubjectRepository, key: string, noteId: string): Promise<{ subject: SubjectDef; note: StoredSubjectNote }> {
  const subject = subjectOrThrow(key)
  const note = await repo.findNote(noteId)
  if (!note || note.subjectKey !== key) throw new SubjectNotFoundError('note')
  return { subject, note }
}

export async function addTextNote(repo: SubjectRepository, key: string, input: { title?: unknown; body?: unknown }, createdById: string | null) {
  subjectOrThrow(key)
  return repo.addNote({ subjectKey: key, title: normalizeTitle(input.title), body: normalizeBody(input.body), storageKey: null, filename: null, contentType: null, bytes: null, pageCount: 0, createdById })
}

/** Where a subject's note files go in the bucket. */
export function noteFolder(key: string): string {
  subjectOrThrow(key)
  return `subjects/${key}/notes`
}

export async function registerNoteFile(
  repo: SubjectRepository,
  key: string,
  input: { title?: unknown; storageKey: string; filename: string; contentType: string; bytes: number; pageCount: number },
  createdById: string | null,
) {
  if (!input.storageKey.startsWith(noteFolder(key) + '/')) throw new SubjectValidationError('that upload does not belong here')
  const title = normalizeTitle(typeof input.title === 'string' && input.title.trim() ? input.title : input.filename.replace(/\.[a-z0-9]+$/i, ''))
  return repo.addNote({
    subjectKey: key,
    title,
    body: null,
    storageKey: input.storageKey,
    filename: input.filename.slice(0, 200),
    contentType: input.contentType.slice(0, 100),
    bytes: input.bytes,
    pageCount: Math.max(1, Math.min(500, Math.round(input.pageCount))),
    createdById,
  })
}

/** Removes a note; returns its storage key (if it had a file) so the route can delete the object too. */
export async function removeNote(repo: SubjectRepository, noteId: string): Promise<string | null> {
  const note = await repo.findNote(noteId)
  if (!note) throw new SubjectNotFoundError('note')
  await repo.deleteNote(note.id)
  return note.storageKey
}

/** Any note file can be viewed by anyone who may see subjects. */
export async function noteFile(repo: SubjectRepository, noteId: string) {
  const note = await repo.findNote(noteId)
  if (!note?.storageKey || !note.contentType || !note.filename) throw new SubjectNotFoundError('note')
  return { storageKey: note.storageKey, contentType: note.contentType, filename: note.filename }
}

// ── quizzes ──────────────────────────────────────────────────────────────────

export interface QuizCard extends SubjectQuizEntity {
  questionCount: number
  /** Students: their best percentage and how many tries; staff: everyone's attempts and the mean best. */
  best: number | null
  tries: number
}

export async function getSubjectQuizzes(repo: SubjectRepository, key: string, who: { canManage: boolean; appUserId: string | null }) {
  const subject = subjectOrThrow(key)
  const quizzes = await repo.listQuizzes(key, who.canManage)
  const attempts = quizzes.length ? await repo.listAttempts(quizzes.map((q) => q.id), who.canManage ? undefined : (who.appUserId ?? '-')) : []
  const cards: QuizCard[] = quizzes.map((q) => {
    const mine = attempts.filter((a) => a.quizId === q.id)
    let best: number | null = null
    if (who.canManage) {
      const perPerson = new Map<string, number>()
      for (const a of mine) perPerson.set(a.appUserId, Math.max(perPerson.get(a.appUserId) ?? 0, pct(a.score, a.total)))
      const vals = [...perPerson.values()]
      best = vals.length ? Math.round(vals.reduce((x, y) => x + y, 0) / vals.length) : null
    } else if (mine.length) {
      best = Math.max(...mine.map((a) => pct(a.score, a.total)))
    }
    return { ...q, best, tries: mine.length }
  })
  return { subject, quizzes: cards }
}

async function quizOrThrow(repo: SubjectRepository, key: string, quizId: string, who: { canManage: boolean; appUserId: string | null }) {
  const subject = subjectOrThrow(key)
  const quiz = await repo.findQuiz(quizId)
  if (!quiz || quiz.subjectKey !== key) throw new SubjectNotFoundError('quiz')
  // A practice quiz is private to the student who made it — staff included.
  const hidden = quiz.kind === 'practice' ? !who.appUserId || quiz.ownerId !== who.appUserId : !quiz.published && !who.canManage
  if (hidden) throw new SubjectNotFoundError('quiz')
  return { subject, quiz }
}

/** Staff tools act on the subject's quizzes only, never on a student's practice quiz. */
async function staffQuizOrThrow(repo: SubjectRepository, quizId: string) {
  const quiz = await repo.findQuiz(quizId)
  if (!quiz || quiz.kind !== 'staff') throw new SubjectNotFoundError('quiz')
  return quiz
}

/** Whether the quiz page opens as the editor (staff, on a staff quiz) or the player. */
export async function quizMode(repo: SubjectRepository, key: string, quizId: string, who: { canManage: boolean; appUserId: string | null }): Promise<'edit' | 'take'> {
  const { quiz } = await quizOrThrow(repo, key, quizId, who)
  return quiz.kind === 'staff' && who.canManage ? 'edit' : 'take'
}

export async function createQuiz(repo: SubjectRepository, key: string, input: { title?: unknown }) {
  subjectOrThrow(key)
  return repo.createQuiz(key, normalizeTitle(input.title, 'quiz name'))
}

export async function updateQuiz(repo: SubjectRepository, quizId: string, input: { title?: unknown; published?: unknown }) {
  const quiz = await staffQuizOrThrow(repo, quizId)
  const data: { title?: string; published?: boolean } = {}
  if (input.title !== undefined) data.title = normalizeTitle(input.title, 'quiz name')
  if (input.published !== undefined) {
    if (typeof input.published !== 'boolean') throw new SubjectValidationError('published must be true or false')
    if (input.published && (await repo.listQuestions(quiz.id)).length === 0) throw new SubjectValidationError('add a question before publishing')
    data.published = input.published
  }
  await repo.updateQuiz(quiz.id, data)
  return quiz
}

export async function deleteQuiz(repo: SubjectRepository, quizId: string) {
  const quiz = await staffQuizOrThrow(repo, quizId)
  await repo.deleteQuiz(quiz.id)
  return quiz
}

async function assertEditable(repo: SubjectRepository, quizId: string) {
  const quiz = await staffQuizOrThrow(repo, quizId)
  if ((await repo.listAttempts([quiz.id])).length > 0) throw new SubjectConflictError('students have taken this quiz, so its questions are locked')
  return quiz
}

export async function addQuizQuestion(repo: SubjectRepository, quizId: string, input: Parameters<typeof normalizeNewQuestion>[0]) {
  const quiz = await assertEditable(repo, quizId)
  return repo.addQuestion(quiz.id, cleanQuestion(input))
}

function cleanQuestion(input: Parameters<typeof normalizeNewQuestion>[0]) {
  try {
    return normalizeNewQuestion(input)
  } catch (e) {
    throw new SubjectValidationError(e instanceof Error ? e.message : 'check the question')
  }
}

export async function updateQuizQuestion(repo: SubjectRepository, quizId: string, questionId: string, input: Parameters<typeof normalizeNewQuestion>[0]) {
  const quiz = await assertEditable(repo, quizId)
  if (!(await repo.updateQuestion(quiz.id, questionId, cleanQuestion(input)))) throw new SubjectNotFoundError('question')
}

export async function deleteQuizQuestion(repo: SubjectRepository, quizId: string, questionId: string) {
  const quiz = await assertEditable(repo, quizId)
  if (!(await repo.deleteQuestion(quiz.id, questionId))) throw new SubjectNotFoundError('question')
}

export interface QuizResult {
  score: number
  total: number
  correct: number
  wrong: number
  unanswered: number
  review: { text: string; options: string[]; correctIndex: number; chosen: number | null; explanation: string | null }[]
}

function resultOf(questions: QuizQuestionRow[], answers: (number | null)[]): QuizResult {
  return {
    ...scoreAttempt(questions, answers),
    review: questions.map((q, i) => ({ text: q.text, options: q.options, correctIndex: q.correctIndex, chosen: answers[i] ?? null, explanation: q.explanation })),
  }
}

/** A student opening a quiz: the questions without their answers, and their past tries. */
export async function getQuizToTake(repo: SubjectRepository, key: string, quizId: string, appUserId: string) {
  const { subject, quiz } = await quizOrThrow(repo, key, quizId, { canManage: false, appUserId })
  const [questions, attempts] = await Promise.all([repo.listQuestions(quiz.id), repo.listAttempts([quiz.id], appUserId)])
  return {
    subject,
    quiz,
    questions: questions.map((q) => ({ id: q.id, text: q.text, options: q.options })),
    tries: attempts.map((a) => ({ pct: pct(a.score, a.total), at: a.createdAt })),
    best: attempts.length ? Math.max(...attempts.map((a) => pct(a.score, a.total))) : null,
  }
}

export async function submitQuiz(repo: SubjectRepository, key: string, quizId: string, appUserId: string, answers: unknown): Promise<QuizResult> {
  const { quiz } = await quizOrThrow(repo, key, quizId, { canManage: false, appUserId })
  const questions = await repo.listQuestions(quiz.id)
  if (questions.length === 0) throw new SubjectValidationError('this quiz has no questions yet')
  if (!Array.isArray(answers)) throw new SubjectValidationError('answers are missing')
  const clean = questions.map((_, i) => {
    const a = answers[i]
    return typeof a === 'number' && Number.isInteger(a) ? a : null
  })
  const marked = scoreAttempt(questions, clean)
  await repo.saveAttempt({ quizId: quiz.id, appUserId, score: marked.score, total: marked.total, correct: marked.correct, wrong: marked.wrong, answers: clean })
  return resultOf(questions, clean)
}

/** Staff: the quiz with its questions and how the class did. */
export async function getQuizToEdit(repo: SubjectRepository, key: string, quizId: string) {
  const { subject, quiz } = await quizOrThrow(repo, key, quizId, { canManage: true, appUserId: null })
  const [questions, attempts] = await Promise.all([repo.listQuestions(quiz.id), repo.listAttempts([quiz.id])])
  const people = new Map<string, QuizAttemptRow[]>()
  for (const a of attempts) people.set(a.appUserId, [...(people.get(a.appUserId) ?? []), a])
  const bests = [...people.values()].map((rows) => Math.max(...rows.map((a) => pct(a.score, a.total))))
  return {
    subject,
    quiz,
    questions,
    stats: { students: people.size, attempts: attempts.length, avgBest: bests.length ? Math.round(bests.reduce((x, y) => x + y, 0) / bests.length) : null },
  }
}

// ── AI-generated quizzes ─────────────────────────────────────────────────────

/**
 * Turns a note into a quiz. kind 'staff' makes an unpublished draft the staff check and
 * publish; kind 'practice' makes a private, ready-to-take quiz for one student, capped at
 * PRACTICE_DAILY_LIMIT a day. Questions already generated from the same note (the staff's,
 * or that student's) are sent as "don't repeat these".
 */
export async function generateQuizFromNote(
  repo: SubjectRepository,
  generator: QuizGenerator,
  loadFile: NoteFileLoader,
  input: { noteId: string; kind: QuizKind; appUserId: string | null; options: { count?: unknown; difficulty?: unknown; language?: unknown }; now: Date },
): Promise<SubjectQuizEntity & { questionCount: number }> {
  const note = await repo.findNote(input.noteId)
  if (!note) throw new SubjectNotFoundError('note')
  const subject = subjectOrThrow(note.subjectKey)
  const request = normalizeGenerateRequest(input.options, input.kind, subject.key)

  let ownerId: string | null = null
  if (input.kind === 'practice') {
    if (!input.appUserId) throw new SubjectValidationError('sign in as a student to make practice quizzes')
    ownerId = input.appUserId
    assertPracticeAllowance(await repo.countPracticeSince(ownerId, startOfIstDay(input.now)))
  }

  let file = null
  if (!note.body) {
    if (!note.storageKey) throw new SubjectValidationError('these notes have nothing to read')
    file = await loadFile(note)
    if (!file) throw new SubjectValidationError('this file can’t be read for a quiz (use a PDF, JPG or PNG under 25 MB)')
  }

  const before = await repo.quizzesFromNote(note.id, ownerId)
  const questions = await generator.generate(
    { subjectName: subject.name, noteTitle: note.title, body: note.body, file, request, avoid: before.questionTexts },
    input.appUserId,
  )
  if (questions.length === 0) throw new SubjectValidationError('no questions could be made from these notes. Are they clear and on one topic?')

  const quiz = await repo.createGeneratedQuiz(
    {
      subjectKey: subject.key,
      title: generatedQuizTitle(note.title, input.kind, before.count + 1),
      kind: input.kind,
      ownerId,
      published: input.kind === 'practice',
      sourceNoteId: note.id,
    },
    questions,
  )
  return { ...quiz, questionCount: questions.length }
}

/** A student's own practice quizzes on a subject, and how many more they may make today. */
export async function getPracticeQuizzes(repo: SubjectRepository, key: string, appUserId: string, now: Date) {
  subjectOrThrow(key)
  const [quizzes, madeToday] = await Promise.all([repo.listPracticeQuizzes(appUserId, key), repo.countPracticeSince(appUserId, startOfIstDay(now))])
  const attempts = quizzes.length ? await repo.listAttempts(quizzes.map((q) => q.id), appUserId) : []
  const cards: QuizCard[] = quizzes.map((q) => {
    const mine = attempts.filter((a) => a.quizId === q.id)
    return { ...q, best: mine.length ? Math.max(...mine.map((a) => pct(a.score, a.total))) : null, tries: mine.length }
  })
  return { quizzes: cards, leftToday: Math.max(0, PRACTICE_DAILY_LIMIT - madeToday) }
}

/** A student removes one of their own practice quizzes (and their tries on it). */
export async function deletePracticeQuiz(repo: SubjectRepository, quizId: string, appUserId: string) {
  const quiz = await repo.findQuiz(quizId)
  if (!quiz || quiz.kind !== 'practice' || quiz.ownerId !== appUserId) throw new SubjectNotFoundError('quiz')
  await repo.deleteQuiz(quiz.id)
  return quiz
}
