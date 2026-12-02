import type { LlmFile } from '@/modules/ai/domain/files'
import type { ExamPaperEntity, PaperQuestion, PscExamEntity } from '../domain/exam-papers'
import type { ReadPaper } from '../domain/paper-reading'

export type StoredPaper = ExamPaperEntity & { storageKey: string | null; bytes: number | null }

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

  listPapers(examId: string, includeDrafts: boolean): Promise<(StoredPaper & { questionCount: number })[]>
  findPaper(id: string): Promise<StoredPaper | null>
  addPaper(data: { examId: string; year: number; title: string; source: string | null; createdById: string | null }): Promise<ExamPaperEntity>
  updatePaper(id: string, data: Partial<{ year: number; title: string; source: string | null; published: boolean }>): Promise<void>
  setPaperFile(id: string, file: { storageKey: string; filename: string; contentType: string; bytes: number }): Promise<void>
  /** Removes the paper with its questions (attempts keep their scores). */
  deletePaper(id: string): Promise<void>

  listQuestions(paperId: string): Promise<PaperQuestion[]>
  /** Every question on the exam's published papers. */
  listPublishedQuestions(examId: string): Promise<PaperQuestion[]>
  addQuestions(paperId: string, questions: { text: string; options: string[]; correctIndex: number; explanation: string | null }[]): Promise<number>
  /** False when the question is not on this paper. */
  deleteQuestion(paperId: string, questionId: string): Promise<boolean>

  /** One person's attempts on an exam, newest first. */
  listAttempts(examId: string, appUserId: string): Promise<PaperAttemptRow[]>
  saveAttempt(data: Omit<PaperAttemptRow, 'id' | 'createdAt'>): Promise<PaperAttemptRow>
}

/** Copies a paper's questions out of its file (the AI, in production; a fake in tests). */
export interface PaperReader {
  read(input: { examName: string; year: number; file: LlmFile }, actorId: string | null): Promise<ReadPaper>
}

/** A paper's file as the model reads it; null when it can't be read. */
export type PaperFileLoader = (paper: StoredPaper) => Promise<LlmFile | null>
