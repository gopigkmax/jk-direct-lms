import type {
  AttemptRow,
  DayCheckRow,
  DayEntity,
  DayFileEntity,
  DayQuestionRow,
  EnrolmentEntity,
  ExamEntity,
  ProgrammeEntity,
  QuestionRow,
} from '../domain/programme'
import type { MlFields } from '../domain/bilingual'
import type { DayContent } from '../domain/day-content'
import type { TopicForSorting, Translated, QuestionToTranslate } from '../domain/translation'
import type { LlmFile } from '@/modules/ai/domain/files'

export interface PersonRef {
  id: string
  email: string
  name: string | null
}

/** Reads ALL of a day's handwritten notes (PDFs and photos) and drafts its topic, facts and quick check. */
export interface DayContentReader {
  read(files: LlmFile[], actorId: string | null): Promise<DayContent>
}

export interface StoredFile extends DayFileEntity {
  storageKey: string
  programmeId: string
  dayNumber: number
}

/** A question in a topic's bank (see domain/question-split). `use` null = spare. */
export interface BankQuestionRow extends MlFields {
  id: string
  programmeId: string
  /** null = not sorted into a topic yet. */
  dayNumber: number | null
  /** Freshly uploaded and not approved: the split leaves it alone. */
  pendingReview?: boolean
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
  use: string | null
  createdAt: Date
}

export type NewChoiceQuestion = { text: string; options: string[]; correctIndex: number; explanation: string | null } & MlFields & { optionsMl?: string[] }

/** What staff review may change on a stored question. */
export type QuestionPatch = Partial<{ text: string; options: string[]; correctIndex: number; explanation: string | null; dayNumber: number | null; pendingReview: boolean } & MlFields & { optionsMl: string[] }>

/** The AI behind two-language questions: translate (and check), and sort a mixed paper into topics. */
export interface QuestionAi {
  translate(questions: QuestionToTranslate[], actorId: string | null): Promise<Translated[]>
  sort(topics: TopicForSorting[], questions: { text: string; options: string[] }[], actorId: string | null): Promise<(number | null)[]>
}

/** What one run of the split writes, all at once. */
export interface SplitWrite {
  /** Bank questions that get their use. */
  assign: { id: string; use: string }[]
  /** Questions added to the end of each exam. */
  exams: { examId: string; questions: NewChoiceQuestion[] }[]
}

export interface ProgrammeRepository {
  listProgrammes(opts: { includeDrafts: boolean }): Promise<(ProgrammeEntity & { students: number; daysFilled: number })[]>
  findProgramme(id: string): Promise<ProgrammeEntity | null>
  /** Creates the programme AND its 18 exam rows (days 5, 10 … 90). */
  createProgramme(data: { title: string; targetExam: string | null; description: string | null }): Promise<ProgrammeEntity>
  setPublished(id: string, published: boolean): Promise<void>
  updateProgramme(id: string, data: { title: string; targetExam: string | null; description: string | null }): Promise<ProgrammeEntity>
  /** Removes the programme and, by cascade, its days, files, exams, enrolments and results. */
  deleteProgramme(id: string): Promise<void>
  /** Storage keys of every file in the programme (so they can be deleted from storage too). */
  listProgrammeFileKeys(id: string): Promise<string[]>
  /** Ends a student's place in the programme (their results are kept). False if not found. */
  endEnrolment(programmeId: string, enrolmentId: string): Promise<boolean>

  listDays(programmeId: string): Promise<DayEntity[]>
  findDay(programmeId: string, dayNumber: number): Promise<DayEntity | null>
  upsertDay(
    programmeId: string,
    data: { dayNumber: number; title: string; titleMl: string | null; notes: string | null; keyFacts?: string[] },
  ): Promise<DayEntity>
  /**
   * Replace a day's facts and multiple-choice questions; optionally retitle it. `saved`: staff checked and
   * saved it (stamps savedAt); false for a fresh AI draft, which clears savedAt until staff save it.
   */
  saveGeneratedContent(
    dayId: string,
    /** `questions: null` keeps the day's quick check as it is (a topic whose questions come from the bank). */
    data: { keyFacts: string[]; questions: NewChoiceQuestion[] | null; title: { title: string; titleMl: string | null } | null; saved?: boolean },
  ): Promise<void>
  /** Empties a day back to "no topic yet": its title, key facts, questions and AI-read time (its notes are gone). */
  clearDayContent(dayId: string, dayNumber: number): Promise<void>
  listDayQuestions(dayId: string): Promise<DayQuestionRow[]>
  /** A multiple-choice question the director typed by hand (the AI writes the rest). */
  addDayQuestion(dayId: string, data: DayContent['questions'][number]): Promise<DayQuestionRow>
  /** Removes one quick-check question from a programme's day. False if it is not in this programme. */
  deleteDayQuestion(programmeId: string, questionId: string): Promise<boolean>
  findDayQuestions(ids: string[]): Promise<(DayQuestionRow & { dayNumber: number })[]>

  listFiles(dayId: string): Promise<DayFileEntity[]>
  findFile(id: string): Promise<StoredFile | null>
  /** Every handwritten-notes file the teacher attached to a day, oldest first (what the AI reads). */
  teacherFiles(dayId: string): Promise<StoredFile[]>
  setNotesEnd(id: string, end: number): Promise<void>
  setQuestionsBanked(ids: string[]): Promise<void>
  /** Days with teacher notes whose practice questions have not been collected yet. */
  daysToCollect(programmeId: string): Promise<number[]>
  /** How many teacher notes files each day of a programme has, keyed by day number (days with none are left out). */
  teacherFileCounts(programmeId: string): Promise<Record<number, number>>
  /** Removes one file row. False if it was not found. */
  deleteFile(id: string): Promise<boolean>
  /** Refiles one file as the other language. False if it was not found. */
  setFileLanguage(id: string, language: string): Promise<boolean>
  addFile(data: {
    language: string
    dayId: string
    appUserId: string | null
    storageKey: string
    filename: string
    contentType: string
    bytes: number
    pageCount: number
  }): Promise<DayFileEntity>

  listExams(programmeId: string): Promise<(ExamEntity & { questionCount: number })[]>
  /** How many students have sat this exam (its questions lock once anyone has). */
  countExamAttempts(examId: string): Promise<number>
  findExam(id: string): Promise<ExamEntity | null>
  listQuestions(examId: string): Promise<QuestionRow[]>
  addQuestion(examId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }): Promise<QuestionRow>

  /** Every question in a programme's banks, topic by topic. */
  listBank(programmeId: string): Promise<BankQuestionRow[]>
  /** New bank questions wait for staff approval. `dayNumber` null = still to be sorted into a topic. */
  addBankQuestions(programmeId: string, dayNumber: number | null, questions: NewChoiceQuestion[], opts?: { approved?: boolean }): Promise<number>
  /** Every day's quick-check questions of a programme; `checked` = staff saved that day. */
  listQuizQuestions(programmeId: string): Promise<(DayQuestionRow & { dayNumber: number; checked: boolean })[]>
  deleteBankQuestion(id: string): Promise<void>
  /** Change one stored question: in the bank, an exam, or a day's quick check. */
  updateQuestion(kind: 'bank' | 'exam' | 'day', id: string, patch: QuestionPatch): Promise<void>
  /** Removes a topic's SPARE bank questions (ones already in a quick check or exam stay). Returns how many went. */
  removeSpareBank(programmeId: string, dayNumber: number): Promise<number>
  /** Writes one split in a single transaction. */
  applySplit(write: SplitWrite): Promise<void>

  /** Seconds a student has spent on a timed exam so far (0 if not started). */
  getExamSeconds(examId: string, enrolmentId: string): Promise<number>
  /** Adds a heartbeat's seconds to a timed exam's clock (never more than really elapsed); returns the new total. */
  addExamSeconds(examId: string, enrolmentId: string, requestedSeconds: number, now: Date): Promise<number>

  findPersonByEmail(email: string): Promise<PersonRef | null>
  findActiveEnrolment(appUserId: string): Promise<EnrolmentEntity | null>
  /** Puts the person on the programme, or re-opens their ended place on it (one place per person per programme). */
  createEnrolment(data: { programmeId: string; appUserId: string; startsOn: string }): Promise<EnrolmentEntity>
  listEnrolments(programmeId: string): Promise<(EnrolmentEntity & { person: PersonRef | null; daysRead: number; examsTaken: number })[]>

  listReadDays(enrolmentId: string): Promise<number[]>
  markRead(enrolmentId: string, dayNumber: number): Promise<void>

  listDayChecks(enrolmentId: string): Promise<DayCheckRow[]>
  findDayCheck(enrolmentId: string, dayNumber: number): Promise<DayCheckRow | null>
  saveDayCheck(row: Omit<DayCheckRow, 'updatedAt'>): Promise<void>
  /** Every passed check in a programme with who passed it (for the weekly ranking). */
  listPassesForProgramme(programmeId: string): Promise<{ appUserId: string; name: string; dayNumber: number; passedOn: string | null; score: number; total: number; studySeconds: number | null }[]>
  /** The student opened a day's notes (kept from the first time only). */
  recordDayStart(enrolmentId: string, dayNumber: number): Promise<void>
  /** Active reading seconds so far on a day (0 if never opened). */
  getActiveSeconds(enrolmentId: string, dayNumber: number): Promise<number>
  /** When the student ticked off every key fact of a day (null if not yet). */
  getFactsAcknowledgedAt(enrolmentId: string, dayNumber: number): Promise<Date | null>
  /** The student ticked off every key fact of a day (kept from the first time). */
  acknowledgeFacts(enrolmentId: string, dayNumber: number, at: Date): Promise<void>
  /** Adds a heartbeat's seconds to the day's active time (never more than really elapsed); returns the new total. */
  addActiveSeconds(enrolmentId: string, dayNumber: number, requestedSeconds: number, now: Date): Promise<number>
  /** One row per student and day where they shared their own notes, with the IST date of the first upload. */
  listUploadsForProgramme(programmeId: string): Promise<{ appUserId: string; dayNumber: number; on: string }[]>
  /** The quickest first-pass times for a day, fastest first. */
  listFastest(programmeId: string, dayNumber: number, limit: number): Promise<{ appUserId: string; name: string; seconds: number }[]>

  listAttempts(enrolmentId: string): Promise<(AttemptRow & { dayNumber: number })[]>
  findAttempt(examId: string, enrolmentId: string): Promise<AttemptRow | null>
  saveAttempt(data: Omit<AttemptRow, 'id' | 'createdAt'>): Promise<AttemptRow>
}
