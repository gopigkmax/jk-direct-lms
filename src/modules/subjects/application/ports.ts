import type { SubjectNoteEntity, SubjectQuizEntity } from '../domain/subjects'
import type { LlmFile } from '@/modules/ai/domain/files'
import type { GenerateRequest, GeneratedQuestion } from '../domain/quiz-generation'

export interface QuizQuestionRow {
  id: string
  quizId: string
  position: number
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

export interface QuizAttemptRow {
  id: string
  quizId: string
  appUserId: string
  score: number
  total: number
  correct: number
  wrong: number
  answers: (number | null)[]
  createdAt: Date
}

export type StoredSubjectNote = SubjectNoteEntity & { storageKey: string | null; bytes: number | null }

export interface SubjectRepository {
  /** Per subject: how many notes, and how many quizzes (published only, unless `includeDrafts`). */
  countBySubject(includeDrafts: boolean): Promise<Map<string, { notes: number; quizzes: number }>>

  listNotes(subjectKey: string): Promise<SubjectNoteEntity[]>
  findNote(id: string): Promise<StoredSubjectNote | null>
  addNote(data: {
    subjectKey: string
    title: string
    body: string | null
    storageKey: string | null
    filename: string | null
    contentType: string | null
    bytes: number | null
    pageCount: number
    createdById: string | null
  }): Promise<SubjectNoteEntity>
  deleteNote(id: string): Promise<void>

  /** The subject's staff quizzes (never students' practice quizzes). */
  listQuizzes(subjectKey: string, includeDrafts: boolean): Promise<(SubjectQuizEntity & { questionCount: number })[]>
  findQuiz(id: string): Promise<SubjectQuizEntity | null>
  createQuiz(subjectKey: string, title: string): Promise<SubjectQuizEntity>

  /** A generated quiz and its questions, written together (no half-made quiz). */
  createGeneratedQuiz(
    data: { subjectKey: string; title: string; kind: 'staff' | 'practice'; ownerId: string | null; published: boolean; sourceNoteId: string },
    questions: { text: string; options: string[]; correctIndex: number; explanation: string | null }[],
  ): Promise<SubjectQuizEntity>
  /** One student's practice quizzes on a subject, newest first. */
  listPracticeQuizzes(ownerId: string, subjectKey: string): Promise<(SubjectQuizEntity & { questionCount: number })[]>
  /** How many practice quizzes this person has made since `since`. */
  countPracticeSince(ownerId: string, since: Date): Promise<number>
  /** Quizzes already generated from a note: staff ones (`ownerId` null) or one student's practice ones. */
  quizzesFromNote(noteId: string, ownerId: string | null): Promise<{ count: number; questionTexts: string[] }>
  updateQuiz(id: string, data: { title?: string; published?: boolean }): Promise<void>
  /** Removes the quiz with its questions and attempts. */
  deleteQuiz(id: string): Promise<void>

  listQuestions(quizId: string): Promise<QuizQuestionRow[]>
  addQuestion(quizId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }): Promise<QuizQuestionRow>
  /** False when the question is not in this quiz. */
  deleteQuestion(quizId: string, questionId: string): Promise<boolean>
  /** False when the question is not there. */
  updateQuestion(quizId: string, questionId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }): Promise<boolean>

  /** Attempts on these quizzes, newest first; one person's only when `appUserId` is given. */
  listAttempts(quizIds: string[], appUserId?: string): Promise<QuizAttemptRow[]>
  saveAttempt(data: Omit<QuizAttemptRow, 'id' | 'createdAt'>): Promise<QuizAttemptRow>
}

/** Writes quiz questions from a note (the AI, in production; a fake in tests). */
export interface QuizGenerator {
  generate(
    input: { subjectName: string; noteTitle: string; body: string | null; file: LlmFile | null; request: GenerateRequest; avoid: string[] },
    actorId: string | null,
  ): Promise<GeneratedQuestion[]>
}

/** A note's file as the model reads it; null when it can't be read (too big, an unreadable type). */
export type NoteFileLoader = (note: StoredSubjectNote) => Promise<LlmFile | null>
