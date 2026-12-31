import type { LlmFile } from '@/modules/ai/domain/files'
import type { ExamPaperEntity, PaperQuestion, PscExamEntity } from '../domain/exam-papers'
import type { ReadPaper } from '../domain/paper-reading'

export type StoredPaper = ExamPaperEntity & {
  storageKey: string | null
  bytes: number | null
  pscCode: string | null
  keyStorageKey: string | null
  keyFilename: string | null
}

/** A timed paper in progress: when the server's clock started, and the answers saved so far. */
export interface PaperStart {
  id: string
  paperId: string
  appUserId: string
  durationMinutes: number
  /** The questions asked, in order. */
  questionIds: string[]
  answers: (number | null)[]
  startedAt: Date
}

export type NewPaperQuestion = { text: string; options: string[]; correctIndex: number; explanation: string | null; number?: number | null; deleted?: boolean }

export interface PaperAttemptRow {
  id: string
  examId: string
  paperId: string | null
  appUserId: string
  questionIds: string[]
  score: number
  total: number
  correct: number
  wrong: number
  answers: (number | null)[]
  createdAt: Date
}

export interface ExamPaperRepository {
  /** Every exam with papers: how many papers and questions (published only, unless `includeDrafts`). */
  listExams(includeDrafts: boolean): Promise<(PscExamEntity & { papers: number; questions: number })[]>
  findExamByKey(key: string): Promise<PscExamEntity | null>
  findExamById(id: string): Promise<PscExamEntity | null>
  /** The exam with this key, made if it does not exist yet. */
  upsertExam(key: string, name: string): Promise<PscExamEntity>

  listPapers(examId: string, includeDrafts: boolean): Promise<(StoredPaper & { /** The ones asked. */ questionCount: number; /** Kept, but PSC cancelled them in its final key. */ cancelledCount: number })[]>
  findPaper(id: string): Promise<StoredPaper | null>
  addPaper(data: { examId: string; year: number; title: string; source: string | null; createdById: string | null; pscCode?: string; durationMinutes?: number | null }): Promise<ExamPaperEntity>
  updatePaper(id: string, data: Partial<{ year: number; title: string; source: string | null; published: boolean; durationMinutes: number | null }>): Promise<void>
  setKeyFile(id: string, file: { keyStorageKey: string; keyFilename: string }): Promise<void>
  /** Of these PSC codes, the ones already on a paper. */
  importedCodes(codes: string[]): Promise<string[]>
  /** Of these PSC codes, the ones an earlier import could not read. */
  rejectedCodes(codes: string[]): Promise<string[]>
  recordRejected(pscCode: string, reason: string): Promise<void>
  setPaperFile(id: string, file: { storageKey: string; filename: string; contentType: string; bytes: number }): Promise<void>
  /** Removes the paper with its questions (attempts keep their scores). */
  deletePaper(id: string): Promise<void>

  listQuestions(paperId: string): Promise<PaperQuestion[]>
  /** Every question on the exam's published papers that can be asked (none PSC deleted). */
  listPublishedQuestions(examId: string): Promise<PaperQuestion[]>
  addQuestions(paperId: string, questions: NewPaperQuestion[]): Promise<number>
  /** False when the question is not on this paper. */
  deleteQuestion(paperId: string, questionId: string): Promise<boolean>
  /** False when the question is not there. */
  updateQuestion(paperId: string, questionId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }): Promise<boolean>

  /** One person's attempts on an exam, newest first. */
  listAttempts(examId: string, appUserId: string): Promise<PaperAttemptRow[]>
  saveAttempt(data: Omit<PaperAttemptRow, 'id' | 'createdAt'>): Promise<PaperAttemptRow>

  findStart(paperId: string, appUserId: string): Promise<PaperStart | null>
  /** Starts the clock, or returns the start already running. */
  createStart(data: Omit<PaperStart, 'id' | 'startedAt' | 'answers'> & { startedAt: Date }): Promise<PaperStart>
  saveStartAnswers(startId: string, answers: (number | null)[]): Promise<void>
  deleteStart(startId: string): Promise<void>
  /** Ends a start and saves its attempt in one step; false when it was already ended. */
  closeStart(startId: string, attempt: Omit<PaperAttemptRow, 'id' | 'createdAt'>): Promise<boolean>
}

/** Copies a paper's questions out of its file (the AI, in production; a fake in tests). */
export interface PaperReader {
  read(input: { examName: string; year: number; file: LlmFile }, actorId: string | null): Promise<ReadPaper & { /** Printed numbers that were seen to be missing and could not be found. */ notRead?: number[]; unread?: number[] }>
}

/** A paper's file as the model reads it; null when it can't be read. */
export type PaperFileLoader = (paper: StoredPaper) => Promise<LlmFile | null>

/** The text inside a paper's answer key PDF; null when it can't be read. */
export type KeyTextLoader = (keyStorageKey: string) => Promise<string | null>
