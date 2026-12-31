import { checkedQuestions, type LeftOut } from '@/modules/exam-papers/domain/paper-reading'
import { normalizeNewQuestion, scoreAttempt } from '@/modules/tests/domain/mock-test'
import type { LlmFile } from '@/modules/ai/domain/files'
import { filesIn, noteLanguage } from '../domain/note-language'
import {
  MentorshipConflictError,
  MentorshipNotFoundError,
  MentorshipValidationError,
  isDayOpenToStudents,
  normalizeAnswers,
  normalizeDay,
  normalizeEnrolment,
  normalizeFileMeta,
  normalizeNewProgramme,
  type AttemptRow,
  type DayFileEntity,
  type EnrolmentEntity,
  type ProgrammeEntity,
} from '../domain/programme'
import {
  cleanActiveSeconds,
  dayPoints,
  dayRanks,
  leaderboard,
  medalForRank,
  notesOpen,
  speedBonuses,
  racesForSpeed,
  speedBonusForRank,
  speedKey,
  rankMove,
  streakOf,
  totalPoints,
  type Medal,
  type RankMove,
  fastestOn,
} from '../domain/gamification'
import { isBlankRight } from '../domain/blank-answer'
import { isApproved, approvedMl, completeMl, fingerprint, mlFieldsOf, type MlFields, type MlText } from '../domain/bilingual'
import { normalizeChoiceQuestion, type ChoiceQuestionInput } from '../domain/choice-question'
import { KEY_FACTS_PER_DAY } from '../domain/day-content'
import { MAX_FILE_BYTES } from '@/modules/ai/domain/files'
import { pickQuiz, quizPool, quizSizeFor, shuffle } from '../domain/quiz'
import { analyse, analysisInputFor, type Analysis } from '../domain/analysis'
import {
  PROGRAMME_DAYS,
  addDays,
  missedDays,
  todayInAppZone,
  unlockLimit,
  dateOfDay,
  dayNumberOn,
  dayState,
  examSlots,
  examState,
  nextExam,
  slotForDay,
  startDateFor,
  windowDaysLeft,
  type ExamSlot,
  type ExamState,
} from '../domain/schedule'
import { hasQuestions, shownPages } from '../domain/notes-cut'
import { DAILY, MAX_BANK_PER_TOPIC, dropRepeats, examDayOf, examPlans, examUse, gapFill, planSplit, summarizeBank, type ExamPlan, type Shortfall, type TopicBankSummary } from '../domain/question-split'
import type { BankQuestionRow, DayContentReader, NewChoiceQuestion, ProgrammeRepository, SplitWrite, StoredFile } from './ports'

// ── director: programme, days, questions, enrolment ─────────────────────────

export function listProgrammes(repo: ProgrammeRepository, opts: { canManage: boolean }) {
  return repo.listProgrammes({ includeDrafts: opts.canManage })
}

export function createProgramme(repo: ProgrammeRepository, input: Parameters<typeof normalizeNewProgramme>[0]) {
  return repo.createProgramme(normalizeNewProgramme(input))
}

export async function publishProgramme(repo: ProgrammeRepository, id: string, published: boolean) {
  if (!(await repo.findProgramme(id))) throw new MentorshipNotFoundError('programme')
  await repo.setPublished(id, published)
}

/** Rename a programme or change its target exam and description. */
export async function updateProgramme(repo: ProgrammeRepository, id: string, input: Parameters<typeof normalizeNewProgramme>[0]) {
  if (!(await repo.findProgramme(id))) throw new MentorshipNotFoundError('programme')
  return repo.updateProgramme(id, normalizeNewProgramme(input))
}

/**
 * Delete a programme for good: its days, notes, exams, students' places and results go with it.
 * The caller must type the programme's name, so it can't happen by a stray click. The files are
 * removed from storage afterwards (best effort: a storage hiccup never blocks the delete).
 */
export async function deleteProgramme(
  repo: ProgrammeRepository,
  id: string,
  confirmTitle: string | null | undefined,
  removeObject: (key: string) => Promise<void>,
): Promise<{ title: string; filesRemoved: number }> {
  const programme = await repo.findProgramme(id)
  if (!programme) throw new MentorshipNotFoundError('programme')
  if ((confirmTitle ?? '').trim().toLowerCase() !== programme.title.trim().toLowerCase()) {
    throw new MentorshipValidationError('type the programme name exactly to confirm the delete')
  }
  const keys = await repo.listProgrammeFileKeys(id)
  await repo.deleteProgramme(id)
  let removed = 0
  for (const key of keys) {
    try {
      await removeObject(key)
      removed += 1
    } catch (err) {
      console.error('[mentorship] could not remove a stored file', key, err)
    }
  }
  return { title: programme.title, filesRemoved: removed }
}

/** Take a student off the programme. They lose access; their results are kept. */
export async function removeStudent(repo: ProgrammeRepository, programmeId: string, enrolmentId: string) {
  if (!(await repo.endEnrolment(programmeId, enrolmentId))) throw new MentorshipNotFoundError('student on this programme')
}

export async function saveDay(repo: ProgrammeRepository, programmeId: string, input: Parameters<typeof normalizeDay>[0]) {
  if (!(await repo.findProgramme(programmeId))) throw new MentorshipNotFoundError('programme')
  return repo.upsertDay(programmeId, normalizeDay(input))
}

export async function addExamQuestion(repo: ProgrammeRepository, examId: string, input: Parameters<typeof normalizeNewQuestion>[0]) {
  if (!(await repo.findExam(examId))) throw new MentorshipNotFoundError('exam')
  return repo.addQuestion(examId, normalizeNewQuestion(input))
}

/**
 * The director types a multiple-choice question for a day by hand. The day is created if it does not exist yet.
 * Students get ten of a day's questions at random each time they take the quick check.
 */
export async function addDayQuestion(repo: ProgrammeRepository, programmeId: string, dayNumber: number, input: ChoiceQuestionInput) {
  if (!(await repo.findProgramme(programmeId))) throw new MentorshipNotFoundError('programme')
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > PROGRAMME_DAYS) throw new MentorshipNotFoundError('day')
  const question = normalizeChoiceQuestion(input)
  const day = (await repo.findDay(programmeId, dayNumber)) ?? (await repo.upsertDay(programmeId, { dayNumber, title: `Day ${dayNumber}`, titleMl: null, notes: null }))
  return repo.addDayQuestion(day.id, question)
}

/**
 * The director looked the AI's draft over and saved it, edited: the topic, the key facts and the multiple-choice
 * questions, all at once. Every question needs four different options, one marked right.
 */
export async function saveDayContent(
  repo: ProgrammeRepository,
  programmeId: string,
  dayNumber: number,
  input: { title?: string | null; titleMl?: string | null; keyFacts?: string[] | null; questions?: (ChoiceQuestionInput & MlFields)[] | null },
) {
  if (!(await repo.findProgramme(programmeId))) throw new MentorshipNotFoundError('programme')
  const existing = await repo.findDay(programmeId, dayNumber)
  const clean = normalizeDay({ dayNumber, title: input.title, titleMl: input.titleMl, notes: existing?.notes ?? null, keyFacts: input.keyFacts ?? [] })
  if (clean.keyFacts.length > KEY_FACTS_PER_DAY) throw new MentorshipValidationError(`keep it to ${KEY_FACTS_PER_DAY} key facts`)
  const questions = (input.questions ?? []).map((q, i) => {
    try {
      const english = normalizeChoiceQuestion(q)
      const hasMl = Boolean(q.textMl?.trim() || q.optionsMl?.some((o) => o.trim()))
      if (!hasMl) return english
      // Saving the day is the approval: what staff saw on screen is what students get.
      const ml = completeMl(english, q)
      if (!ml) throw new MentorshipValidationError('fill in the Malayalam question and all four options, or clear them all')
      return { ...english, textMl: ml.text, optionsMl: ml.options, explanationMl: ml.explanation, mlApprovedFor: fingerprint(english) }
    } catch (err) {
      if (err instanceof MentorshipValidationError) throw new MentorshipValidationError(`question ${i + 1}: ${err.message}`)
      throw err
    }
  })
  if (questions.length > 20) throw new MentorshipValidationError('keep it to 20 questions')
  const day = existing ?? (await repo.upsertDay(programmeId, { dayNumber, title: clean.title, titleMl: clean.titleMl, notes: null }))
  await repo.saveGeneratedContent(day.id, { keyFacts: clean.keyFacts, questions, title: { title: clean.title, titleMl: clean.titleMl }, saved: true })
  return { keyFacts: clean.keyFacts.length, questions: questions.length }
}

/** Take one of the teacher's notes files off a day (a wrong upload). The stored object goes too, best effort. */
export async function removeTeacherFile(repo: ProgrammeRepository, programmeId: string, fileId: string, removeObject: (key: string) => Promise<void>) {
  const file = await repo.findFile(fileId)
  if (!file || file.programmeId !== programmeId || file.appUserId !== null) throw new MentorshipNotFoundError('notes file')
  await repo.deleteFile(fileId)
  try {
    await removeObject(file.storageKey)
  } catch (err) {
    console.error('[mentorship] could not remove a stored file', file.storageKey, err)
  }
  // The last notes file gone: what the AI read from it (topic, facts, questions) goes too, so the day is
  // empty again and ready for new notes, instead of keeping a topic with nothing behind it.
  const left = (await repo.teacherFiles(file.dayId)).length
  if (left === 0) await repo.clearDayContent(file.dayId, file.dayNumber)
  return { filesLeft: left, dayCleared: left === 0 }
}

/** Looks in a file for where its practice questions start, once, and remembers the answer. */
export type NotesScanner = (file: StoredFile) => Promise<number | null>

export async function withNotesEnd(repo: ProgrammeRepository, file: StoredFile, scan: NotesScanner): Promise<StoredFile> {
  // A student's own upload is theirs to see in full.
  if (file.appUserId !== null || file.notesEnd != null) return file
  const end = await scan(file)
  if (end === null) return file
  await repo.setNotesEnd(file.id, end)
  return { ...file, notesEnd: end }
}

/** A day's notes files as they are shown: the pages of notes only, without the practice questions. */
export async function notesOnly(repo: ProgrammeRepository, shown: DayFileEntity[], scan: NotesScanner): Promise<DayFileEntity[]> {
  return Promise.all(
    shown.map(async (f) => {
      if (f.notesEnd != null) return { ...f, pageCount: shownPages(f) }
      const stored = await repo.findFile(f.id)
      return stored ? { ...f, pageCount: shownPages(await withNotesEnd(repo, stored, scan)) } : f
    }),
  )
}

/**
 * The practice questions printed in a day's notes join that topic's bank, waiting for approval like any
 * uploaded file. The two language sets carry the same questions, so one is read: English when it has them
 * (preparing the bank adds the Malayalam). Each file is collected once; a question already banked is skipped.
 */
export async function importNotesQuestions(
  repo: ProgrammeRepository,
  scan: NotesScanner,
  programmeId: string,
  dayNumber: number,
  read: (file: StoredFile, target: BankTarget) => Promise<{ questions: NewChoiceQuestion[]; leftOut?: LeftOut[] }>,
): Promise<{ added: number; leftOut: LeftOut[] }> {
  const day = await repo.findDay(programmeId, dayNumber)
  if (!day) return { added: 0, leftOut: [] }
  const files: StoredFile[] = []
  for (const stored of await repo.teacherFiles(day.id)) files.push(await withNotesEnd(repo, stored, scan))
  const language = files.some((f) => noteLanguage(f.language) === 'en' && hasQuestions(f)) ? 'en' : 'ml'
  // Once one set has been collected, the other is only its translation.
  const otherDone = files.some((f) => f.questionsBankedAt && noteLanguage(f.language) !== language)
  const unread = otherDone ? [] : files.filter((f) => !f.questionsBankedAt && noteLanguage(f.language) === language && hasQuestions(f))
  let added = 0
  const missed: LeftOut[] = []
  for (const file of unread) {
    const bank = await repo.listBank(programmeId)
    const room = MAX_BANK_PER_TOPIC - bank.filter((q) => q.dayNumber === dayNumber).length
    if (room <= 0) return { added, leftOut: missed }
    const { questions, leftOut = [] } = await read(file, { label: `Day ${dayNumber}: ${day.title}`, existing: known(bank), room })
    // The AI is only asked to skip known questions; this is the guarantee.
    added += await repo.addBankQuestions(programmeId, dayNumber, dropRepeats(questions, bank).fresh)
    // One already in the bank is not lost, so it is not listed.
    missed.push(...leftOut.filter((q) => q.reason !== 'in_exam' && q.reason !== 'repeat'))
  }
  // A file that could not be opened (no cut yet) is left to be tried again.
  await repo.setQuestionsBanked(files.filter((f) => f.notesEnd != null).map((f) => f.id))
  return { added, leftOut: missed }
}

/** Refile one of the teacher's notes files as English or Malayalam. */
export async function setTeacherFileLanguage(repo: ProgrammeRepository, programmeId: string, fileId: string, language: unknown) {
  const file = await repo.findFile(fileId)
  if (!file || file.programmeId !== programmeId || file.appUserId !== null) throw new MentorshipNotFoundError('notes file')
  await repo.setFileLanguage(fileId, noteLanguage(language))
}

export async function deleteDayQuestion(repo: ProgrammeRepository, programmeId: string, questionId: string) {
  if (!(await repo.deleteDayQuestion(programmeId, questionId))) throw new MentorshipNotFoundError('question')
}

/** Enrol a student. Their Day 1 is the day AFTER `joinedOn` (default: today). */
export async function enrolStudent(
  repo: ProgrammeRepository,
  programmeId: string,
  input: { email?: string | null; joinedOn?: string | null },
  today: string,
): Promise<EnrolmentEntity> {
  if (!(await repo.findProgramme(programmeId))) throw new MentorshipNotFoundError('programme')
  const { email, joinedOn } = normalizeEnrolment(input, today)
  const person = await repo.findPersonByEmail(email)
  if (!person) throw new MentorshipNotFoundError(`a person with email ${email} (add them under Admin → People first); they`)
  if (await repo.findActiveEnrolment(person.id)) {
    throw new MentorshipConflictError('That student is already in a programme')
  }
  return repo.createEnrolment({ programmeId, appUserId: person.id, startsOn: startDateFor(joinedOn) })
}

// ── AI: the notes become the day's topic, key facts and quick check ─────────

const PLACEHOLDER_TITLE = /^Day \d+$/

/** Most a day's notes may add up to for one AI read (all files together). */
export const MAX_DAY_NOTES_BYTES = 2 * MAX_FILE_BYTES

/**
 * Reads ALL of the day's handwritten notes (every PDF and photo the director added) and drafts its topic,
 * 5 key facts and 5 fill-in-the-blank questions, so the director only uploads notes. A topic the director
 * typed is never overwritten; only the "Day N" placeholder is.
 */
export async function generateDayContent(
  repo: ProgrammeRepository,
  reader: DayContentReader,
  loadFile: (file: StoredFile) => Promise<LlmFile | null>,
  programmeId: string,
  dayNumber: number,
  actorId: string | null,
): Promise<{ title: string; keyFacts: number; questions: number; files: number; source: 'ai' | 'offline' }> {
  const day = await repo.findDay(programmeId, dayNumber)
  if (!day) throw new MentorshipNotFoundError('day')
  // Both language sets say the same thing: read one of them (English when there is one).
  const stored = filesIn(await repo.teacherFiles(day.id), 'en')
  if (stored.length === 0) throw new MentorshipValidationError('upload the handwritten notes for this day first')
  if (stored.reduce((n, f) => n + f.bytes, 0) > MAX_DAY_NOTES_BYTES) {
    throw new MentorshipValidationError(`this day's notes are too large to read at once (over ${Math.round(MAX_DAY_NOTES_BYTES / 1_000_000)} MB). Use smaller scans`)
  }
  const llmFiles: LlmFile[] = []
  for (const f of stored) {
    const loaded = await loadFile(f)
    if (!loaded) throw new MentorshipValidationError(`"${f.filename}" could not be opened for reading (use a PDF, JPG or PNG)`)
    llmFiles.push(loaded)
  }
  const content = await reader.read(llmFiles, actorId)
  if (!content.title && content.keyFacts.length === 0 && content.questions.length === 0) {
    throw new MentorshipValidationError('nothing could be read from these notes. Is the file clear and upright?')
  }
  const retitle = content.title && (!day.title || PLACEHOLDER_TITLE.test(day.title)) ? { title: content.title, titleMl: content.titleMl } : null
  if (content.keyFacts.length === 0 && content.questions.length === 0) {
    // Only a topic came back (the offline reader): rename the day, and leave any typed key facts alone.
    if (retitle) await repo.upsertDay(programmeId, { dayNumber, title: retitle.title, titleMl: retitle.titleMl ?? day.titleMl, notes: day.notes })
    return { title: retitle?.title ?? day.title, keyFacts: 0, questions: 0, files: stored.length, source: content.source ?? 'ai' }
  }
  // A topic whose quick check comes from the uploaded bank keeps it: the AI only fills days with no bank questions.
  const fromBank = (await repo.listBank(programmeId)).some((q) => q.dayNumber === dayNumber && q.use === DAILY)
  await repo.saveGeneratedContent(day.id, { keyFacts: content.keyFacts, questions: fromBank ? null : content.questions, title: retitle })
  return { title: retitle?.title ?? day.title, keyFacts: content.keyFacts.length, questions: fromBank ? 0 : content.questions.length, files: stored.length, source: content.source ?? 'ai' }
}

// ── student: the journey ────────────────────────────────────────────────────

export interface JourneyDay {
  dayNumber: number
  state: 'locked' | 'today' | 'read' | 'behind'
  /** Titles show only once a day has opened (no peeking ahead). */
  title: string | null
  hasNotes: boolean
}

export interface JourneyExam {
  examId: string
  slot: ExamSlot
  state: ExamState
  questionCount: number
  /** Whole days left while open, counting today. */
  daysLeft: number
  /** Calendar date it opens, `YYYY-MM-DD`. */
  opensOn: string
  /** Whole days until it opens (0 once open or past). */
  daysUntil: number
  attempt: { score: number; total: number; correct: number; wrong: number } | null
}

export interface DayLogEntry {
  dayNumber: number
  title: string | null
  /** Passed the quick check (the day is finished). */
  done: boolean
  /** Best quick-check score, e.g. 7 of 10; null if not attempted. */
  score: number | null
  total: number | null
  /** Seconds from opening the day to the first pass. */
  studySeconds: number | null
  /** The student uploaded their own handwritten notes for this day. */
  notesSaved: boolean
}

export interface Journey {
  programme: ProgrammeEntity
  enrolment: EnrolmentEntity
  currentDay: number
  days: JourneyDay[]
  exams: JourneyExam[]
  readCount: number
  today: JourneyDay | null
  next: JourneyExam | null
  streak: number
  /** Passed today's quick check already (the streak is safe for today). */
  doneToday: boolean
  /** Days finished in the last 7 days (today and the 6 before): drives the weekly challenge. */
  weekDone: number
  /** Questions missed earlier that the revision card will bring back. */
  revisionCount: number
  /** `move`: your rank against where it stood at the end of yesterday. */
  ranking: ReturnType<typeof leaderboard> & { move: RankMove }
  /** Points since day 1 (finished days with speed bonus + shared notes): the player's level. */
  totalPoints: number
  /**
   * Where the day and exam links go. A student's go to the student pages; a director looking at the
   * same board is sent to the editors instead.
   */
  links: { dayBase: string; examBase: string }
  /** The student's own record, newest day first: finished, how they scored, how long it took, notes saved. */
  dayLog: DayLogEntry[]
  /** True for a director's view of the board: the same screen with no personal progress of their own. */
  director: boolean
  /** The current topic as a race: the fastest students and your own time. */
  speedRun: { dayNumber: number; title: string | null; top: FastRow[]; mineSeconds: number | null } | null
}

/** One student on a "quickest to save the day" list. */
export interface FastRow {
  name: string
  seconds: number
  mine: boolean
  /** Gold, silver or bronze for the three quickest; null after that. */
  medal: Medal | null
  /** Their streak (a fire shows from 5 days). */
  streak: number
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'Student'

/** Everything the programme screen needs, or null if this person is not in this programme. */
export async function getJourney(repo: ProgrammeRepository, appUserId: string, today: string, programmeId?: string): Promise<Journey | null> {
  const enrolment = await repo.findActiveEnrolment(appUserId)
  if (!enrolment || (programmeId && enrolment.programmeId !== programmeId)) return null
  const programme = await repo.findProgramme(enrolment.programmeId)
  if (!programme) return null
  return buildJourney(repo, programme, enrolment, appUserId, today, false)
}

/**
 * The SAME board a student sees, for a director: real league and speed run for the programme, the real
 * exam list, but no personal progress (a director is not on the programme). "Today" is the latest day
 * with notes, and every day is open so the director can click into any of them to edit.
 */
export async function getDirectorJourney(repo: ProgrammeRepository, programmeId: string, directorId: string, today: string): Promise<Journey | null> {
  const [programme, written] = await Promise.all([repo.findProgramme(programmeId), repo.listDays(programmeId)])
  if (!programme) return null
  const latest = Math.max(1, ...written.map((d) => d.dayNumber))
  const enrolment: EnrolmentEntity = { id: 'director-view', programmeId: programme.id, appUserId: directorId, startsOn: addDays(today, -(latest - 1)), status: 'active' }
  return buildJourney(repo, programme, enrolment, directorId, today, true)
}

async function buildJourney(
  repo: ProgrammeRepository,
  programme: ProgrammeEntity,
  enrolment: EnrolmentEntity,
  appUserId: string,
  today: string,
  director: boolean,
): Promise<Journey> {
  const none = <T,>(): Promise<T[]> => Promise.resolve([])
  const [dayRows, examRows, read, attempts, checks, passes, uploads] = await Promise.all([
    repo.listDays(programme.id),
    repo.listExams(programme.id),
    director ? none<number>() : repo.listReadDays(enrolment.id),
    director ? none<Awaited<ReturnType<ProgrammeRepository['listAttempts']>>[number]>() : repo.listAttempts(enrolment.id),
    director ? none<Awaited<ReturnType<ProgrammeRepository['listDayChecks']>>[number]>() : repo.listDayChecks(enrolment.id),
    repo.listPassesForProgramme(programme.id),
    repo.listUploadsForProgramme(programme.id),
  ])
  const currentDay = dayNumberOn(enrolment.startsOn, today)
  const readSet = new Set([...read, ...checks.filter((c) => c.passed).map((c) => c.dayNumber)])
  const byDay = new Map(dayRows.map((d) => [d.dayNumber, d]))
  const days: JourneyDay[] = Array.from({ length: PROGRAMME_DAYS }, (_, i) => {
    const n = i + 1
    const raw = dayState(n, currentDay, readSet)
    const state = director && raw === 'locked' ? 'behind' : raw
    const row = byDay.get(n)
    const shown = director || isDayOpenToStudents(row) ? row : undefined
    return { dayNumber: n, state, title: state === 'locked' ? null : (shown?.title ?? null), hasNotes: Boolean(shown) }
  })
  const attemptByDay = new Map(attempts.map((a) => [a.dayNumber, a]))
  const examByDay = new Map(examRows.map((e) => [e.dayNumber, e]))
  const exams: JourneyExam[] = examSlots().flatMap((slot) => {
    const row = examByDay.get(slot.dayNumber)
    if (!row) return []
    const a = attemptByDay.get(slot.dayNumber)
    return [
      {
        examId: row.id,
        slot,
        state: examState(slot, currentDay, Boolean(a)),
        questionCount: row.questionCount,
        daysLeft: windowDaysLeft(slot, currentDay),
        opensOn: dateOfDay(enrolment.startsOn, slot.dayNumber),
        daysUntil: Math.max(0, slot.dayNumber - currentDay),
        attempt: a ? { score: a.score, total: a.total, correct: a.correct, wrong: a.wrong } : null,
      },
    ]
  })
  const nx = nextExam(currentDay, new Set(attempts.map((a) => a.dayNumber)))

  const passDates = checks.filter((c) => c.passedOn).map((c) => c.passedOn as string)
  // The ranking runs over the whole programme: every saved day's points, speed medals and shared notes.
  const standings = standingsFrom(passes, uploads, today)
  const rows = [...standings.values()].map((s) => ({ id: s.appUserId, name: firstName(s.name), points: s.points, streak: s.streak }))
  if (!standings.has(appUserId)) rows.push({ id: appUserId, name: 'You', points: 0, streak: 0 })
  const me = standings.get(appUserId)
  const ranking = leaderboard(rows.filter((r) => r.points > 0 || r.id === appUserId), appUserId, 3)
  // Yesterday's board, to show which way you went. No arrow while nobody had points yet.
  const earlier = [...standingsFrom(passes, uploads, today, today).values()].filter((s) => s.points > 0).map((s) => ({ id: s.appUserId, name: firstName(s.name), points: s.points }))
  if (earlier.length && !earlier.some((r) => r.id === appUserId)) earlier.push({ id: appUserId, name: 'You', points: 0 })
  const move = ranking.mine ? rankMove(ranking.mine.rank, leaderboard(earlier, appUserId).mine?.rank) : null

  // The current topic as a race: the quickest first-pass times, and yours.
  const focus = days.find((d) => d.state === 'today') ?? (currentDay >= 1 ? days[Math.min(currentDay, PROGRAMME_DAYS) - 1] : null)
  const fastest = focus ? fastestOn(passes, focus.dayNumber, 5) : []
  const myCheck = focus ? checks.find((c) => c.dayNumber === focus.dayNumber) : undefined

  // The per-day record: the point of the programme. Newest day first.
  const myUploadDays = new Set(uploads.filter((u) => u.appUserId === appUserId).map((u) => u.dayNumber))
  const checkByDay = new Map(checks.map((c) => [c.dayNumber, c]))
  const dayLog: DayLogEntry[] = director
    ? []
    : days
        .filter((d) => d.dayNumber <= Math.min(currentDay, PROGRAMME_DAYS))
        .map((d) => {
          const c = checkByDay.get(d.dayNumber)
          return {
            dayNumber: d.dayNumber,
            title: d.title,
            done: d.state === 'read',
            score: c ? c.score : null,
            total: c ? c.total : null,
            studySeconds: c?.studySeconds ?? null,
            notesSaved: myUploadDays.has(d.dayNumber),
          }
        })
        .reverse()

  return {
    programme,
    enrolment,
    currentDay,
    days,
    exams,
    readCount: readSet.size,
    today: days.find((d) => d.state === 'today') ?? null,
    next: nx ? (exams.find((e) => e.slot.dayNumber === nx.slot.dayNumber) ?? null) : null,
    streak: streakOf(passDates, today),
    doneToday: passDates.includes(today),
    weekDone: passDates.filter((d) => d >= addDays(today, -6) && d <= today).length,
    revisionCount: checks.reduce((n, c) => n + c.missedQuestionIds.length, 0),
    ranking: { ...ranking, move },
    totalPoints: me?.points ?? 0,
    dayLog,
    links: director
      ? { dayBase: `/smart-topics/${programme.id}/day`, examBase: `/smart-topics/${programme.id}/exam` }
      : { dayBase: '/smart-topics/day', examBase: '/smart-topics/exam' },
    director,
    speedRun: focus
      ? {
          dayNumber: focus.dayNumber,
          title: focus.title,
          top: rankFastest(fastest).map((f) => ({ name: firstName(f.name), seconds: f.seconds, mine: f.appUserId === appUserId, medal: f.medal, streak: standings.get(f.appUserId)?.streak ?? 0 })),
          mineSeconds: myCheck?.studySeconds ?? null,
        }
      : null,
  }
}

// ── standings: points over the whole programme, medals and streaks ──────────

/** One student's standing in their programme. */
export interface Standing {
  appUserId: string
  name: string
  /** Every saved day (10 + 3 a right − 1 a wrong + the speed medal bonus) + shared notes, since day 1. */
  points: number
  /** Days in a row with a saved day, up to today. */
  streak: number
  medals: Record<Medal, number>
  daysDone: number
}

type PassRow = Awaited<ReturnType<ProgrammeRepository['listPassesForProgramme']>>[number]
type UploadRow = Awaited<ReturnType<ProgrammeRepository['listUploadsForProgramme']>>[number]

/**
 * Everyone's standing from the programme's passes and uploads. Speed medals are re-judged across the whole batch.
 * With `before`, only what happened before that date counts: the board as it stood then.
 */
export function standingsFrom(allPasses: readonly PassRow[], allUploads: readonly UploadRow[], today: string, before?: string): Map<string, Standing> {
  const passes = before ? allPasses.filter((p) => p.passedOn !== null && p.passedOn < before) : allPasses
  const uploads = before ? allUploads.filter((u) => u.on < before) : allUploads
  const times = passes.map((p) => ({ appUserId: p.appUserId, dayNumber: p.dayNumber, studySeconds: p.studySeconds, score: p.score, total: p.total }))
  const ranks = dayRanks(times)
  const bonuses = speedBonuses(times)
  const rows = new Map<string, { name: string; passes: { passedOn: string | null; score: number; total: number; speedBonus: number }[]; uploads: number; medals: Record<Medal, number> }>()
  const entry = (id: string, name: string) => {
    const e = rows.get(id) ?? { name, passes: [], uploads: 0, medals: { gold: 0, silver: 0, bronze: 0 } }
    rows.set(id, e)
    return e
  }
  for (const p of passes) {
    const e = entry(p.appUserId, p.name)
    const k = speedKey(p.dayNumber, p.appUserId)
    e.passes.push({ passedOn: p.passedOn, score: p.score, total: p.total, speedBonus: bonuses.get(k) ?? 0 })
    const medal = medalForRank(ranks.get(k) ?? null)
    if (medal) e.medals[medal] += 1
  }
  for (const u of uploads) entry(u.appUserId, rows.get(u.appUserId)?.name ?? 'Student').uploads += 1
  const out = new Map<string, Standing>()
  for (const [id, e] of rows) {
    out.set(id, {
      appUserId: id,
      name: e.name,
      points: totalPoints(e.passes, Array.from({ length: e.uploads })),
      streak: streakOf(e.passes.filter((p) => p.passedOn).map((p) => p.passedOn as string), today),
      medals: e.medals,
      daysDone: e.passes.length,
    })
  }
  return out
}

/** Every student's standing in a programme (for the class leaderboard on Progress). */
export async function getProgrammeStandings(repo: ProgrammeRepository, programmeId: string, today: string, before?: string): Promise<Map<string, Standing>> {
  const [passes, uploads] = await Promise.all([repo.listPassesForProgramme(programmeId), repo.listUploadsForProgramme(programmeId)])
  return standingsFrom(passes, uploads, today, before)
}

/** The quickest list with medals: ties share a rank, and only ranks 1–3 get one. */
function rankFastest<T extends { seconds: number }>(rows: readonly T[]): (T & { rank: number; medal: Medal | null })[] {
  return rows.map((r) => {
    const rank = rows.filter((x) => x.seconds < r.seconds).length + 1
    return { ...r, rank, medal: medalForRank(rank) }
  })
}

export interface DayView {
  programmeId: string
  day: { dayNumber: number; title: string; titleMl: string | null; notes: string | null; keyFacts: string[] } | null
  dayNumber: number
  isRead: boolean
  date: string
  teacherFiles: DayFileEntity[]
  myFiles: DayFileEntity[]
  currentDay: number
  /** The furthest day this student can open right now (the next-day links stop here). */
  unlockedThrough: number
  /** How many questions the quiz will ask (5, or fewer if the day has fewer). The questions come when Save is pressed. */
  quizSize: number
  check: { score: number; total: number; passed: boolean; attempts: number; studySeconds: number | null } | null
  /** Active reading seconds already on the clock for this student (so it resumes where it stopped). */
  activeSeconds: number
  /** The quickest students to save this day (first names), fastest first, with their medals and streaks. */
  fastest: FastRow[]
  /** The student already ticked off every key fact (the quick check is open to them). */
  factsAcknowledged: boolean
  /** Points the saved day earned (null until it is saved). */
  pointsEarned: number | null
  /** The student's speed medal on this day so far (null if none). */
  medal: Medal | null
  /** Only in a director's view: the whole question bank WITH answers, so they can look it over. */
  review?: ReviewQuestion[]
  /** Once the student saved the day: the questions as they answered them, with the right answers and why. */
  savedReview?: CheckReview[] | null
}

/** A quick-check question with its answer: a blank (answer set) or an older multiple choice (options). */
export interface ReviewQuestion {
  text: string
  answer: string | null
  acceptedAnswers: string[]
  options: string[]
  correctIndex: number
  explanation: string | null
  /** The approved Malayalam, when there is one. */
  ml?: MlText
}

/** `{ ml }` for a question whose Malayalam staff approved, else nothing: unapproved text never leaves the server. */
function mlOf(q: MlFields & { text: string; options: string[] }): { ml?: MlText } {
  const ml = approvedMl(q)
  return ml ? { ml } : {}
}

const toReview = (q: MlFields & { text: string; answer: string | null; acceptedAnswers: string[]; options: string[]; correctIndex: number; explanation: string | null }): ReviewQuestion => ({
  ...(q.answer ? {} : mlOf(q)),
  text: q.text,
  answer: q.answer,
  acceptedAnswers: q.acceptedAnswers,
  options: q.answer ? [] : q.options,
  correctIndex: q.correctIndex,
  explanation: q.explanation,
})

/** The day's quickest list, with each person's streak (from the programme's passes). */
async function fastestFor(repo: ProgrammeRepository, programmeId: string, dayNumber: number, appUserId: string | null, today: string): Promise<FastRow[]> {
  const passes = await repo.listPassesForProgramme(programmeId)
  const fastest = fastestOn(passes, dayNumber, 5)
  const streak = (id: string) => streakOf(passes.filter((p) => p.appUserId === id && p.passedOn).map((p) => p.passedOn as string), today)
  return rankFastest(fastest).map((f) => ({ name: firstName(f.name), seconds: f.seconds, mine: f.appUserId === appUserId, medal: f.medal, streak: streak(f.appUserId) }))
}

/** Which days this student has saved: finished quick checks plus days marked read. */
async function finishedDays(repo: ProgrammeRepository, enrolment: EnrolmentEntity): Promise<Set<number>> {
  const [read, checks] = await Promise.all([repo.listReadDays(enrolment.id), repo.listDayChecks(enrolment.id)])
  return new Set([...read, ...checks.filter((c) => c.passed).map((c) => c.dayNumber)])
}

/**
 * May this student open this day right now? A day opens when its DATE has come, whether or not earlier days
 * were saved: missed days stay open to catch up on, and tomorrow always brings tomorrow's chapter.
 */
async function assertDayOpen(repo: ProgrammeRepository, enrolment: EnrolmentEntity, dayNumber: number, today: string): Promise<{ currentDay: number; limit: number }> {
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > PROGRAMME_DAYS) throw new MentorshipNotFoundError('day')
  const currentDay = dayNumberOn(enrolment.startsOn, today)
  const limit = unlockLimit(currentDay)
  if (dayNumber > limit) throw new MentorshipValidationError(`Day ${dayNumber} opens on ${dateOfDay(enrolment.startsOn, dayNumber)}`)
  if (!notesOpen(currentDay)) throw new MentorshipValidationError('Your access to the notes has ended')
  return { currentDay, limit }
}

/** A student's missed Smart Topics days (date passed, never saved), for the Tasks page. */
export interface MissedSummary {
  programmeTitle: string
  currentDay: number
  missed: { dayNumber: number; title: string | null }[]
}

/** The missed days of one person's active programme, or null if they are not on one. */
export async function getMissedDays(repo: ProgrammeRepository, appUserId: string, today: string): Promise<MissedSummary | null> {
  const enrolment = await repo.findActiveEnrolment(appUserId)
  if (!enrolment) return null
  const [programme, finished, dayRows] = await Promise.all([repo.findProgramme(enrolment.programmeId), finishedDays(repo, enrolment), repo.listDays(enrolment.programmeId)])
  if (!programme) return null
  const currentDay = dayNumberOn(enrolment.startsOn, today)
  const titles = new Map(dayRows.filter(isDayOpenToStudents).map((d) => [d.dayNumber, d.title]))
  return { programmeTitle: programme.title, currentDay, missed: missedDays(currentDay, finished).map((n) => ({ dayNumber: n, title: titles.get(n) ?? null })) }
}

async function enrolmentOrThrow(repo: ProgrammeRepository, appUserId: string): Promise<EnrolmentEntity> {
  const enrolment = await repo.findActiveEnrolment(appUserId)
  if (!enrolment) throw new MentorshipNotFoundError('your Smart Topics programme')
  return enrolment
}

/**
 * A day as a director sees it: the same screen a student studies from (notes, key facts, the quick check),
 * with no personal progress and every day open. The quick check also carries its answers for review.
 */
export async function getDirectorDayView(repo: ProgrammeRepository, programmeId: string, dayNumber: number, today: string): Promise<DayView> {
  if (!(await repo.findProgramme(programmeId))) throw new MentorshipNotFoundError('programme')
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > PROGRAMME_DAYS) throw new MentorshipNotFoundError('day')
  const day = await repo.findDay(programmeId, dayNumber)
  const [files, questions, fastest] = await Promise.all([
    day ? repo.listFiles(day.id) : Promise.resolve([]),
    day ? repo.listDayQuestions(day.id) : Promise.resolve([]),
    fastestFor(repo, programmeId, dayNumber, null, today),
  ])
  const quizSize = quizSizeFor(quizPool(questions).length)
  return {
    programmeId,
    day: day ? { dayNumber, title: day.title, titleMl: day.titleMl, notes: day.notes, keyFacts: day.keyFacts } : null,
    dayNumber,
    isRead: false,
    date: '',
    teacherFiles: files.filter((f) => f.appUserId === null),
    myFiles: [],
    currentDay: PROGRAMME_DAYS,
    unlockedThrough: PROGRAMME_DAYS,
    quizSize,
    check: null,
    activeSeconds: 0,
    fastest,
    factsAcknowledged: true,
    pointsEarned: null,
    medal: null,
    review: quizPool(questions).map(toReview),
  }
}

/** A day opens on its date and stays open (until the grace period after the programme): no peeking ahead. */
export async function getDayView(repo: ProgrammeRepository, appUserId: string, dayNumber: number, today: string): Promise<DayView> {
  const enrolment = await enrolmentOrThrow(repo, appUserId)
  const { currentDay, limit } = await assertDayOpen(repo, enrolment, dayNumber, today)
  const [found, read, check, activeSeconds, factsAt, passes] = await Promise.all([
    repo.findDay(enrolment.programmeId, dayNumber),
    repo.listReadDays(enrolment.id),
    repo.findDayCheck(enrolment.id, dayNumber),
    repo.getActiveSeconds(enrolment.id, dayNumber),
    repo.getFactsAcknowledgedAt(enrolment.id, dayNumber),
    repo.listPassesForProgramme(enrolment.programmeId),
  ])
  // A day staff have not saved yet is not there for students: no notes, facts or quick check.
  const day = isDayOpenToStudents(found) ? found : null
  const [files, questions] = day ? await Promise.all([repo.listFiles(day.id), repo.listDayQuestions(day.id)]) : [[], []]
  const fastest = await fastestFor(repo, enrolment.programmeId, dayNumber, appUserId, today)
  const quizSize = quizSizeFor(quizPool(questions).length)
  // My speed rank on this day among everyone who has saved it so far, and what the day earned me.
  const rank = dayRanks(passes.filter((p) => p.dayNumber === dayNumber).map((p) => ({ appUserId: p.appUserId, dayNumber, studySeconds: p.studySeconds, score: p.score, total: p.total }))).get(speedKey(dayNumber, appUserId)) ?? null
  const pointsEarned = check?.passed ? dayPoints(check.score, check.total - check.score, speedBonusForRank(rank)) : null
  return {
    programmeId: enrolment.programmeId,
    day: day ? { dayNumber, title: day.title, titleMl: day.titleMl, notes: day.notes, keyFacts: day.keyFacts } : null,
    dayNumber,
    isRead: read.includes(dayNumber) || Boolean(check?.passed),
    date: dateOfDay(enrolment.startsOn, dayNumber),
    teacherFiles: files.filter((f) => f.appUserId === null),
    myFiles: files.filter((f) => f.appUserId === appUserId),
    currentDay,
    unlockedThrough: limit,
    quizSize,
    check: check ? { score: check.score, total: check.total, passed: check.passed, attempts: check.attempts, studySeconds: check.studySeconds } : null,
    activeSeconds,
    fastest,
    factsAcknowledged: factsAt !== null || (day?.keyFacts.length ?? 0) === 0,
    pointsEarned,
    medal: check?.passed ? medalForRank(rank) : null,
    savedReview: check?.passed ? (check.savedAnswers ?? null) : null,
  }
}

/**
 * The student ticked off every key fact of a day. The quick check opens only after this, so the facts are
 * really looked at, not scrolled past.
 */
export async function acknowledgeFacts(repo: ProgrammeRepository, appUserId: string, dayNumber: number, today: string, now: Date = new Date()) {
  const enrolment = await enrolmentOrThrow(repo, appUserId)
  await assertDayOpen(repo, enrolment, dayNumber, today)
  await repo.acknowledgeFacts(enrolment.id, dayNumber, now)
}

/** The day as students may use it: null until a super admin or staff member has saved it. */
async function studentDay(repo: ProgrammeRepository, programmeId: string, dayNumber: number) {
  const day = await repo.findDay(programmeId, dayNumber)
  return isDayOpenToStudents(day) ? day : null
}

/** The quick check stays shut until the day's key facts are ticked off (a day with no facts has nothing to tick). */
async function assertFactsAcknowledged(repo: ProgrammeRepository, enrolmentId: string, dayNumber: number, keyFacts: readonly string[]) {
  if (keyFacts.length === 0) return
  if (!(await repo.getFactsAcknowledgedAt(enrolmentId, dayNumber))) throw new MentorshipValidationError('tick off the key facts first')
}

/** The student opened a day's notes: remember when, once, so the study time can be measured. */
export async function startDay(repo: ProgrammeRepository, appUserId: string, dayNumber: number, today: string) {
  const enrolment = await enrolmentOrThrow(repo, appUserId)
  await assertDayOpen(repo, enrolment, dayNumber, today)
  await repo.recordDayStart(enrolment.id, dayNumber)
}

/**
 * A heartbeat from the day screen: the student has been actively reading for about this many seconds.
 * Only counts while the notes are on screen (the browser stops sending when the tab is hidden), never more
 * than was really asked or really elapsed, and not after the day is finished. Returns the running total.
 */
export async function tickDay(repo: ProgrammeRepository, appUserId: string, dayNumber: number, seconds: number, today: string, now: Date = new Date()): Promise<number> {
  const enrolment = await enrolmentOrThrow(repo, appUserId)
  await assertDayOpen(repo, enrolment, dayNumber, today)
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new MentorshipValidationError('seconds must be a number')
  const check = await repo.findDayCheck(enrolment.id, dayNumber)
  if (check?.passed) return check.studySeconds ?? 0 // the clock stopped when the day was saved
  return repo.addActiveSeconds(enrolment.id, dayNumber, seconds, now)
}

/** A question as the student gets it: a blank to type into, or (older days) choices. Never the answer. */
export interface QuizQuestion {
  id: string
  kind: 'blank' | 'choice'
  text: string
  options: string[]
  ml?: MlText
}

export interface DayQuiz {
  questions: QuizQuestion[]
}

const isBlank = (q: { answer: string | null }) => q.answer !== null

/** A saved day is closed for good: it can be read again, but its quick check cannot be redone. */
async function assertDayNotSaved(repo: ProgrammeRepository, enrolment: EnrolmentEntity, dayNumber: number) {
  if ((await finishedDays(repo, enrolment)).has(dayNumber)) {
    throw new MentorshipConflictError('you have already saved this day, so its quiz is closed')
  }
}

/** The quick check: TEN random questions from the day's bank, in a fresh order every time, without answers. */
export async function getDayQuiz(repo: ProgrammeRepository, appUserId: string, dayNumber: number, today: string, random: () => number = Math.random): Promise<DayQuiz> {
  const enrolment = await enrolmentOrThrow(repo, appUserId)
  await assertDayOpen(repo, enrolment, dayNumber, today)
  await assertDayNotSaved(repo, enrolment, dayNumber)
  const day = await studentDay(repo, enrolment.programmeId, dayNumber)
  const bank = day ? await repo.listDayQuestions(day.id) : []
  if (!day || bank.length === 0) throw new MentorshipValidationError('this day has no quick check yet')
  await assertFactsAcknowledged(repo, enrolment.id, dayNumber, day.keyFacts)
  const picked = pickQuiz(quizPool(bank), undefined, random)
  return {
    questions: picked.map((q) => {
      const ml = isBlank(q) ? null : approvedMl(q)
      // No explanation here: it would give the answer away before the check.
      return { id: q.id, kind: isBlank(q) ? 'blank' : 'choice', text: q.text, options: isBlank(q) ? [] : q.options, ...(ml ? { ml: { ...ml, explanation: null } } : {}) }
    }),
  }
}

/** Is this answer right? A blank is compared as typed text, a choice by its index. */
export function answerIsRight(q: { answer: string | null; acceptedAnswers: string[]; correctIndex: number }, given: unknown): boolean {
  if (isBlank(q)) return typeof given === 'string' && isBlankRight(given, q.answer as string, q.acceptedAnswers)
  return typeof given === 'number' && given === q.correctIndex
}

/** For a day with no quick check yet (nothing drafted): finish it by marking it read. */
export async function markDayRead(repo: ProgrammeRepository, appUserId: string, dayNumber: number, today: string) {
  const enrolment = await enrolmentOrThrow(repo, appUserId)
  await assertDayOpen(repo, enrolment, dayNumber, today)
  const day = await studentDay(repo, enrolment.programmeId, dayNumber)
  if (!day) throw new MentorshipValidationError('your teacher is still preparing this day')
  if ((await repo.listDayQuestions(day.id)).length > 0) {
    throw new MentorshipValidationError('take the quick check to save this day')
  }
  await repo.markRead(enrolment.id, dayNumber)
}

// ── the daily quick check ───────────────────────────────────────────────────

export interface DayCheckResult {
  correct: number
  total: number
  /** Active seconds from opening the day to saving it. */
  studySeconds: number | null
  /** Points this day earned: 10 + 3 a right answer − 1 a wrong one + the speed bonus. */
  pointsEarned: number
  speedBonus: number
  /** Where this time stands among everyone who has saved the day so far (1 = quickest). */
  fastestRank: number | null
  /** Gold, silver or bronze for the three quickest so far. */
  medal: Medal | null
  streak: number
  review: CheckReview[]
}

/** One answered question, with the right answer, for the result screen. */
export interface CheckReview {
  kind: 'blank' | 'choice'
  text: string
  /** What the student typed (blank) or chose (choice index); null if left empty. */
  given: string | number | null
  right: boolean
  /** The answer to show: the blank's answer, or the right choice. */
  answer: string
  options: string[]
  correctIndex: number
  explanation: string | null
  ml?: MlText
}

/**
 * Save the day with its quick check. `answers` maps question id to what was typed in the blank (or, for a choice
 * question, the chosen option). The quiz must be exactly the questions asked (10, or the whole bank when it is
 * smaller), and the key facts must have been ticked off first. There is ONE attempt: whatever the score, this
 * SAVES the day, stops the clock, ranks the time against the batch and earns the points. The quiz then stays shut.
 */
export async function submitDayCheck(
  repo: ProgrammeRepository,
  appUserId: string,
  dayNumber: number,
  answers: unknown,
  today: string,
): Promise<DayCheckResult> {
  const enrolment = await enrolmentOrThrow(repo, appUserId)
  await assertDayOpen(repo, enrolment, dayNumber, today)
  await assertDayNotSaved(repo, enrolment, dayNumber)
  const day = await studentDay(repo, enrolment.programmeId, dayNumber)
  const bank = day ? await repo.listDayQuestions(day.id) : []
  if (!day || bank.length === 0) throw new MentorshipValidationError('this day has no quick check yet')
  await assertFactsAcknowledged(repo, enrolment.id, dayNumber, day.keyFacts)
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new MentorshipValidationError('answers are required')
  const given = answers as Record<string, unknown>
  const ids = Object.keys(given)
  // Only questions the quiz can ask count: on a day with MCQs, its old blank questions are never asked.
  const pool = quizPool(bank)
  const byId = new Map(pool.map((q) => [q.id, q]))
  if (ids.length !== quizSizeFor(pool.length) || ids.some((id) => !byId.has(id))) {
    throw new MentorshipValidationError('these are not the questions that were asked')
  }
  const quiz = ids.map((id) => byId.get(id)!)
  const typed = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 120) || null : typeof v === 'number' && Number.isInteger(v) ? v : null)
  const rights = quiz.map((q) => answerIsRight(q, typed(given[q.id])))
  const marks = { correct: rights.filter(Boolean).length, total: quiz.length }
  const prev = await repo.findDayCheck(enrolment.id, dayNumber)
  // Asked again on the fresh record: another tab may have saved the day since the check above.
  if (prev?.passed) throw new MentorshipConflictError('you have already saved this day, so its quiz is closed')
  const studySeconds = prev?.studySeconds ?? cleanActiveSeconds(await repo.getActiveSeconds(enrolment.id, dayNumber))
  const missedNow = quiz.filter((_, i) => !rights[i]).map((q) => q.id)
  const review: CheckReview[] = quiz.map((q, i) => ({
    kind: isBlank(q) ? 'blank' : 'choice',
    text: q.text,
    given: typed(given[q.id]),
    right: rights[i],
    answer: isBlank(q) ? (q.answer as string) : (q.options[q.correctIndex] ?? ''),
    options: isBlank(q) ? [] : q.options,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
    ...(isBlank(q) ? {} : mlOf(q)),
  }))
  await repo.saveDayCheck({
    enrolmentId: enrolment.id,
    dayNumber,
    score: marks.correct,
    total: marks.total,
    attempts: (prev?.attempts ?? 0) + 1,
    // `passed` means the day is saved: streaks, points and the closed quiz all key on it.
    passed: true,
    passedOn: today,
    studySeconds,
    // questions from this quiz are re-judged; ones from other draws keep their status
    missedQuestionIds: [...(prev?.missedQuestionIds ?? []).filter((id) => !byId.has(id) || !ids.includes(id)), ...missedNow],
    savedAnswers: review,
  })
  await repo.markRead(enrolment.id, dayNumber)
  const checks = await repo.listDayChecks(enrolment.id)
  let fastestRank: number | null = null
  if (studySeconds !== null && racesForSpeed({ score: marks.correct, total: marks.total })) {
    const board = fastestOn(await repo.listPassesForProgramme(enrolment.programmeId), dayNumber, 100)
    const mine = board.find((b) => b.appUserId === appUserId)
    // Ties share a rank: the rank is one more than the number of strictly quicker students.
    fastestRank = mine ? board.filter((b) => b.seconds < mine.seconds).length + 1 : null
  }
  const bonus = speedBonusForRank(fastestRank)
  return {
    correct: marks.correct,
    total: marks.total,
    studySeconds,
    pointsEarned: dayPoints(marks.correct, marks.total - marks.correct, bonus),
    speedBonus: bonus,
    fastestRank,
    medal: medalForRank(fastestRank),
    streak: streakOf(checks.filter((c) => c.passedOn).map((c) => c.passedOn as string), today),
    review,
  }
}

// ── revision: yesterday's misses come back, automatically ───────────────────

export interface RevisionQuestion extends ReviewQuestion {
  id: string
  dayNumber: number
  kind: 'blank' | 'choice'
}

/** Up to 5 questions the student missed in earlier days, oldest first. */
export async function getRevision(repo: ProgrammeRepository, appUserId: string, limit = 5): Promise<RevisionQuestion[]> {
  const enrolment = await repo.findActiveEnrolment(appUserId)
  if (!enrolment) return []
  // Only days the student has saved: before that, revision would give away the answers to a quick check still to pass.
  const checks = (await repo.listDayChecks(enrolment.id)).filter((c) => c.passed && c.missedQuestionIds.length > 0).sort((a, b) => a.dayNumber - b.dayNumber)
  const ids = checks.flatMap((c) => c.missedQuestionIds).slice(0, limit)
  if (ids.length === 0) return []
  const rows = await repo.findDayQuestions(ids)
  const byId = new Map(rows.map((r) => [r.id, r]))
  return ids.flatMap((id) => {
    const q = byId.get(id)
    return q ? [{ id, dayNumber: q.dayNumber, kind: isBlank(q) ? ('blank' as const) : ('choice' as const), ...toReview(q) }] : []
  })
}

/** Clears the questions answered right from the person's "missed" lists. Blanks are marked on the server. */
export async function submitRevision(repo: ProgrammeRepository, appUserId: string, answers: Record<string, string | number | null>): Promise<{ cleared: number }> {
  const enrolment = await enrolmentOrThrow(repo, appUserId)
  const ids = Object.keys(answers).slice(0, 20)
  if (ids.length === 0) return { cleared: 0 }
  const rows = await repo.findDayQuestions(ids)
  const right = new Set(rows.filter((q) => answerIsRight(q, answers[q.id])).map((q) => q.id))
  let cleared = 0
  for (const c of await repo.listDayChecks(enrolment.id)) {
    const keep = c.missedQuestionIds.filter((id) => !right.has(id))
    if (keep.length !== c.missedQuestionIds.length) {
      cleared += c.missedQuestionIds.length - keep.length
      await repo.saveDayCheck({ ...c, missedQuestionIds: keep })
    }
  }
  return { cleared }
}

// ── files: handwritten notes ────────────────────────────────────────────────

export type FileOwner = { kind: 'teacher' } | { kind: 'student'; appUserId: string }

/**
 * Resolve where an upload goes, validating that the programme exists (teacher)
 * or the day has opened (student). Returns the folder for the storage key,
 * built from ids WE trust, never from the request body.
 */
export async function prepareUpload(
  repo: ProgrammeRepository,
  owner: FileOwner,
  input: { programmeId?: string; dayNumber: number },
  today: string,
): Promise<{ folder: string; programmeId: string }> {
  let programmeId: string
  if (owner.kind === 'student') {
    const enrolment = await enrolmentOrThrow(repo, owner.appUserId)
    await assertDayOpen(repo, enrolment, input.dayNumber, today)
    programmeId = enrolment.programmeId
  } else {
    if (!input.programmeId || !(await repo.findProgramme(input.programmeId))) throw new MentorshipNotFoundError('programme')
    if (!Number.isInteger(input.dayNumber) || input.dayNumber < 1 || input.dayNumber > PROGRAMME_DAYS) {
      throw new MentorshipValidationError(`day must be a number from 1 to ${PROGRAMME_DAYS}`)
    }
    programmeId = input.programmeId
  }
  const who = owner.kind === 'student' ? `student-${owner.appUserId}` : 'teacher'
  return { programmeId, folder: `smart-topics/${programmeId}/day-${input.dayNumber}/${who}` }
}

export async function registerFile(
  repo: ProgrammeRepository,
  owner: FileOwner,
  input: { programmeId: string; dayNumber: number; storageKey: string; filename?: string; contentType?: string; bytes?: number; pageCount?: number; language?: string },
  expectedFolder: string,
): Promise<DayFileEntity> {
  if (!input.storageKey.startsWith(expectedFolder + '/')) throw new MentorshipValidationError('that upload does not belong here')
  const meta = normalizeFileMeta(input)
  let day = await repo.findDay(input.programmeId, input.dayNumber)
  if (!day) {
    // The teacher can upload notes for a day before typing anything: the day is created
    // with a placeholder topic that the AI (or the teacher) replaces.
    if (owner.kind !== 'teacher') throw new MentorshipNotFoundError('day')
    day = await repo.upsertDay(input.programmeId, { dayNumber: input.dayNumber, title: `Day ${input.dayNumber}`, titleMl: null, notes: null })
  }
  const pageCount = Math.max(1, Math.min(300, Math.round(input.pageCount ?? 1)))
  return repo.addFile({ dayId: day.id, appUserId: owner.kind === 'student' ? owner.appUserId : null, storageKey: input.storageKey, ...meta, pageCount, language: noteLanguage(input.language) })
}

/**
 * May this person VIEW this file? Managers: any. Students: the teacher's files and
 * their own, on days that opened, while access hasn't expired.
 */
export async function authoriseFile(
  repo: ProgrammeRepository,
  fileId: string,
  who: { appUserId: string | null; canManage: boolean },
  today: string,
): Promise<StoredFile> {
  const file = await repo.findFile(fileId)
  if (!file) throw new MentorshipNotFoundError('file')
  if (who.canManage) return file
  if (!who.appUserId) throw new MentorshipNotFoundError('file')
  const enrolment = await repo.findActiveEnrolment(who.appUserId)
  if (!enrolment || enrolment.programmeId !== file.programmeId) throw new MentorshipNotFoundError('file')
  const currentDay = dayNumberOn(enrolment.startsOn, today)
  const limit = unlockLimit(currentDay)
  const mine = file.appUserId === who.appUserId
  if (!(mine || file.appUserId === null) || file.dayNumber > limit || !notesOpen(currentDay)) {
    throw new MentorshipNotFoundError('file')
  }
  if (!mine && !(await studentDay(repo, file.programmeId, file.dayNumber))) throw new MentorshipNotFoundError('file')
  return file
}

// ── exams ───────────────────────────────────────────────────────────────────

export interface TakeableExam {
  programmeId: string
  examId: string
  slot: ExamSlot
  daysLeft: number
  /** A timed exam (the megas): seconds left on the clock, which runs only while the exam is on screen. Null = no limit. */
  secondsLeft: number | null
  questions: { id: string; text: string; options: string[]; ml?: MlText }[]
}

async function openExam(repo: ProgrammeRepository, appUserId: string, examId: string, today: string) {
  const enrolment = await enrolmentOrThrow(repo, appUserId)
  const exam = await repo.findExam(examId)
  if (!exam || exam.programmeId !== enrolment.programmeId) throw new MentorshipNotFoundError('exam')
  const slot = slotForDay(exam.dayNumber)
  if (!slot) throw new MentorshipNotFoundError('exam')
  const attempt = await repo.findAttempt(examId, enrolment.id)
  const currentDay = dayNumberOn(enrolment.startsOn, today)
  return { enrolment, exam, slot, attempt, currentDay, state: examState(slot, currentDay, Boolean(attempt)) }
}

/** Questions WITHOUT answers; only while the window is open and not yet taken. */
export async function getExamForTaking(repo: ProgrammeRepository, appUserId: string, examId: string, today: string): Promise<TakeableExam> {
  const { enrolment, exam, slot, state, currentDay } = await openExam(repo, appUserId, examId, today)
  if (state === 'locked') throw new MentorshipValidationError(`This exam opens on day ${slot.dayNumber}`)
  if (state === 'missed') throw new MentorshipValidationError('This exam window has closed')
  if (state === 'taken') throw new MentorshipConflictError('You have already taken this exam')
  const questions = await repo.listQuestions(examId)
  if (questions.length === 0) throw new MentorshipValidationError('Your teacher is still preparing this exam')
  const limit = examSecondsLimit(slot)
  return {
    programmeId: exam.programmeId,
    examId,
    slot,
    daysLeft: windowDaysLeft(slot, currentDay),
    secondsLeft: limit === null ? null : Math.max(0, limit - (await repo.getExamSeconds(examId, enrolment.id))),
    questions: questions.map((q) => {
      const ml = approvedMl(q)
      return { id: q.id, text: q.text, options: q.options, ...(ml ? { ml: { ...ml, explanation: null } } : {}) }
    }),
  }
}

/** A timed exam's limit in seconds, or null for none. */
export function examSecondsLimit(slot: Pick<ExamSlot, 'minutes'>): number | null {
  return slot.minutes === null ? null : slot.minutes * 60
}

/**
 * The heartbeat of a timed exam: while the exam is on screen the page reports the seconds that passed. Leaving the
 * page stops the heartbeat, so the clock pauses. Returns the seconds left (null for an exam with no limit).
 */
export async function tickExam(repo: ProgrammeRepository, appUserId: string, examId: string, seconds: unknown, today: string, now: Date = new Date()): Promise<{ secondsLeft: number | null }> {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new MentorshipValidationError('seconds must be a number')
  const { enrolment, slot, state } = await openExam(repo, appUserId, examId, today)
  const limit = examSecondsLimit(slot)
  if (limit === null || state !== 'open') return { secondsLeft: limit === null ? null : 0 }
  const used = await repo.addExamSeconds(examId, enrolment.id, seconds, now)
  return { secondsLeft: Math.max(0, limit - used) }
}

export interface ExamResult {
  programmeId: string
  slot: ExamSlot
  score: number
  total: number
  correct: number
  wrong: number
  unanswered: number
  /** Revealed only because the exam is over for this student. */
  review: { text: string; options: string[]; chosen: number | null; correctIndex: number; explanation: string | null; ml?: MlText }[]
}

async function buildResult(repo: ProgrammeRepository, programmeId: string, examId: string, slot: ExamSlot, attempt: AttemptRow): Promise<ExamResult> {
  const questions = await repo.listQuestions(examId)
  return {
    programmeId,
    slot,
    score: attempt.score,
    total: attempt.total,
    correct: attempt.correct,
    wrong: attempt.wrong,
    unanswered: attempt.total - attempt.correct - attempt.wrong,
    review: questions.map((q, i) => ({
      text: q.text,
      options: q.options,
      chosen: attempt.answers[i] ?? null,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      ...mlOf(q),
    })),
  }
}

export async function submitExam(
  repo: ProgrammeRepository,
  appUserId: string,
  examId: string,
  answers: unknown,
  today: string,
): Promise<ExamResult> {
  const { enrolment, exam, slot, state } = await openExam(repo, appUserId, examId, today)
  if (state === 'locked') throw new MentorshipValidationError(`This exam opens on day ${slot.dayNumber}`)
  if (state === 'missed') throw new MentorshipValidationError('This exam window has closed')
  if (state === 'taken') throw new MentorshipConflictError('You have already taken this exam')
  const questions = await repo.listQuestions(examId)
  const clean = normalizeAnswers(answers, questions.length)
  const marks = scoreAttempt(questions, clean)
  const attempt = await repo.saveAttempt({
    examId,
    enrolmentId: enrolment.id,
    score: marks.score,
    total: marks.total,
    correct: marks.correct,
    wrong: marks.wrong,
    answers: clean,
  })
  return buildResult(repo, exam.programmeId, examId, slot, attempt)
}

/** Results exist only AFTER the exam was taken. */
export async function getExamResult(repo: ProgrammeRepository, appUserId: string, examId: string, today: string): Promise<ExamResult> {
  const { exam, slot, attempt } = await openExam(repo, appUserId, examId, today)
  if (!attempt) throw new MentorshipNotFoundError('result (take the exam first)')
  return buildResult(repo, exam.programmeId, examId, slot, attempt)
}

/** Where a student stands, for the director's list. */
export interface StudentTrack {
  enrolmentId: string
  name: string
  /** Where they are on the calendar (1–90, or beyond/before). */
  currentDay: number
  /** Per finished day: best score and study time. */
  done: { dayNumber: number; score: number; studySeconds: number | null }[]
  /** Days where they uploaded their own notes. */
  notesDays: number[]
}

/** Every student's per-day record on a programme, for the director to track. */
export async function listStudentTracks(repo: ProgrammeRepository, programmeId: string, today: string): Promise<StudentTrack[]> {
  const [enrolments, passes, uploads] = await Promise.all([
    repo.listEnrolments(programmeId),
    repo.listPassesForProgramme(programmeId),
    repo.listUploadsForProgramme(programmeId),
  ])
  return enrolments.map((e) => ({
    enrolmentId: e.id,
    name: e.person?.name?.trim() || e.person?.email || 'Student',
    currentDay: dayNumberOn(e.startsOn, today),
    done: passes.filter((p) => p.appUserId === e.appUserId).map((p) => ({ dayNumber: p.dayNumber, score: p.score, studySeconds: p.studySeconds })).sort((a, b) => a.dayNumber - b.dayNumber),
    notesDays: uploads.filter((u) => u.appUserId === e.appUserId).map((u) => u.dayNumber).sort((a, b) => a - b),
  }))
}

export function percent(score: number, total: number): number {
  return total > 0 ? Math.round((score / total) * 100) : 0
}

/** One student's analysis, for the director to pick from — the same reading the student sees. */
export interface StudentAnalysis {
  enrolmentId: string
  appUserId: string
  name: string
  analysis: Analysis
  /** Where they stand in the game: points, place among the programme, streak and speed medals. */
  standing?: StudentStanding
  /** Their saved days, newest first. */
  log?: SavedDay[]
}

export interface StudentStanding {
  points: number
  /** Null until they have points. */
  rank: number | null
  of: number
  streak: number
  medals?: Record<Medal, number>
}

export interface SavedDay {
  dayNumber: number
  score: number | null
  total: number | null
  studySeconds: number | null
}

/** Every active student's record on a programme, read as analyses (see domain/analysis), by name. */
export async function listStudentAnalyses(repo: ProgrammeRepository, programmeId: string, today: string, before?: string): Promise<StudentAnalysis[]> {
  const [enrolments, examRows, uploads, passes] = await Promise.all([repo.listEnrolments(programmeId), repo.listExams(programmeId), repo.listUploadsForProgramme(programmeId), repo.listPassesForProgramme(programmeId)])
  const standings = standingsFrom(passes, uploads, today, before)
  const examDays = examRows.map((e) => e.dayNumber)
  const active = enrolments.filter((e) => e.status === 'active')
  const inputs = await Promise.all(
    active.map(async (e) => {
      const [readDays, checks, attempts] = await Promise.all([repo.listReadDays(e.id), repo.listDayChecks(e.id), repo.listAttempts(e.id)])
      const log: SavedDay[] = checks
        .filter((c) => c.passed)
        .sort((a, b) => b.dayNumber - a.dayNumber)
        .map((c) => ({ dayNumber: c.dayNumber, score: c.score, total: c.total, studySeconds: c.studySeconds }))
      const input = analysisInputFor({
        currentDay: dayNumberOn(e.startsOn, today),
        readDays,
        checks,
        // With `before`, exams sat since that date are left out (for where the board stood then).
        attempts: before ? attempts.filter((a) => todayInAppZone(a.createdAt) < before) : attempts,
        uploadDays: uploads.filter((u) => u.appUserId === e.appUserId).map((u) => u.dayNumber),
        examDays,
      })
      return { input, log }
    }),
  )
  const points = active.map((e) => standings.get(e.appUserId)?.points ?? 0)
  return active
    .map((e, i) => {
      const mine = standings.get(e.appUserId)
      const standing: StudentStanding = {
        points: points[i],
        rank: points[i] > 0 ? points.filter((p) => p > points[i]).length + 1 : null,
        of: active.length,
        streak: mine?.streak ?? 0,
        medals: mine?.medals ?? { gold: 0, silver: 0, bronze: 0 },
      }
      return { enrolmentId: e.id, appUserId: e.appUserId, name: e.person?.name?.trim() || e.person?.email || 'Student', analysis: analyse(inputs[i].input), standing, log: inputs[i].log }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Most questions one Smart Topics exam takes from uploaded papers. */
export const MAX_EXAM_QUESTIONS = 150

/** Where a Smart Topics exam's uploaded question papers live in the bucket. */
export const examPaperFolder = (programmeId: string, examId: string) => `smart-topics/${programmeId}/exams/${examId}/question-paper`

type ReadPaperQuestions = { text: string; options: string[]; correctIndex: number; explanation: string | null }[]

/**
 * The director uploaded a question paper for a Smart Topics exam: `read` turns it into MCQs (the AI, behind a
 * port). Nothing is saved: they are shown to be checked, and saveExamPaper puts them in.
 */
export async function readExamPaper(
  repo: ProgrammeRepository,
  programmeId: string,
  examId: string,
  storageKey: string,
  read: (target: { label: string; existing: { text: string; options: string[] }[]; room: number }) => Promise<{ questions: ReadPaperQuestions; skipped: number; leftOut?: LeftOut[] }>,
): Promise<{ questions: ReadPaperQuestions; skipped: number; leftOut: LeftOut[]; title: string }> {
  const exam = await repo.findExam(examId)
  if (!exam || exam.programmeId !== programmeId) throw new MentorshipNotFoundError('exam')
  if (!storageKey.startsWith(examPaperFolder(programmeId, examId) + '/')) throw new MentorshipValidationError('that upload does not belong to this exam')
  // Results pair each student's answers with the questions by position: adding more after anyone sat it would skew them.
  if ((await repo.countExamAttempts(examId)) > 0) throw new MentorshipConflictError('students have already sat this exam, so its questions are locked')
  const title = slotForDay(exam.dayNumber)?.title ?? `Exam · day ${exam.dayNumber}`
  const existing = await repo.listQuestions(examId)
  const { questions, skipped, leftOut = [] } = await read({ label: title, existing, room: MAX_EXAM_QUESTIONS - existing.length })
  return { questions, skipped, leftOut, title }
}

/** Save on the questions read from a paper, as the director left them. */
export async function saveExamPaper(repo: ProgrammeRepository, programmeId: string, examId: string, storageKey: string, input: unknown): Promise<{ added: number; leftOut: LeftOut[]; title: string }> {
  const { questions, leftOut, title } = await readExamPaper(repo, programmeId, examId, storageKey, async ({ existing, room }) => checkedQuestions(input, { existingQuestions: existing, room }))
  for (const q of questions) await repo.addQuestion(examId, q)
  return { added: questions.length, leftOut, title }
}

// ── the question bank: ready-made MCQs per topic, split so none repeats ─────

/** Where a topic's uploaded question-bank files live in the bucket. */
export const bankFolder = (programmeId: string, dayNumber: number) => `smart-topics/${programmeId}/bank/day-${dayNumber}`

function assertTopic(dayNumber: number) {
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > PROGRAMME_DAYS) throw new MentorshipValidationError(`topic must be a day from 1 to ${PROGRAMME_DAYS}`)
}

/**
 * Staff uploaded a file of ready-made MCQs for a topic: `read` turns it into clean questions (the AI, behind a
 * port) and they join the topic's bank as spares. A question already in any of the programme's banks is skipped,
 * so the same question can't end up in two places.
 */
export async function importBankQuestions(
  repo: ProgrammeRepository,
  programmeId: string,
  dayNumber: number,
  storageKey: string,
  read: (target: BankTarget) => Promise<{ questions: NewChoiceQuestion[]; leftOut?: LeftOut[] }>,
): Promise<{ added: number; leftOut: LeftOut[]; total: number }> {
  if (!(await repo.findProgramme(programmeId))) throw new MentorshipNotFoundError('programme')
  assertTopic(dayNumber)
  if (!storageKey.startsWith(bankFolder(programmeId, dayNumber) + '/')) throw new MentorshipValidationError('that upload does not belong to this topic')
  const bank = await repo.listBank(programmeId)
  const mine = bank.filter((q) => q.dayNumber === dayNumber).length
  const room = MAX_BANK_PER_TOPIC - mine
  if (room <= 0) throw new MentorshipValidationError(`this topic already holds ${MAX_BANK_PER_TOPIC} questions`)
  const day = await repo.findDay(programmeId, dayNumber)
  const label = day && !/^Day \d+$/.test(day.title) ? `Day ${dayNumber}: ${day.title}` : `Day ${dayNumber} question bank`
  const { questions, leftOut = [] } = await read({ label, existing: known(bank), room })
  const { fresh, repeated } = dropRepeats(questions, bank)
  const added = await repo.addBankQuestions(programmeId, dayNumber, fresh)
  return { added, leftOut: [...leftOut, ...inBank(repeated)], total: mine + added }
}

type BankTarget = { label: string; existing: { text: string; options: string[] }[]; room: number }

/** Every question the bank already holds, in either language, so a re-upload adds nothing twice. */
const known = (bank: BankQuestionRow[]) => bank.flatMap((q) => [{ text: q.text, options: q.options }, ...(q.textMl ? [{ text: q.textMl, options: q.optionsMl ?? [] }] : [])])

/** Questions read from the file that the bank already holds, as lines for the person who uploaded it. */
const inBank = (repeated: { text: string }[]): LeftOut[] => repeated.map((q) => ({ number: null, text: q.text.slice(0, 120), reason: 'in_exam' }))

/** Where uploaded files with questions from several topics live in the bucket. */
export const mixedBankFolder = (programmeId: string) => `smart-topics/${programmeId}/bank/mixed`

/**
 * A file with questions from several topics mixed together. They join the bank unsorted and waiting for
 * approval; preparing them (see question-language) sorts each into a topic and adds the Malayalam.
 */
export async function importMixedQuestions(
  repo: ProgrammeRepository,
  programmeId: string,
  storageKey: string,
  read: (target: BankTarget) => Promise<{ questions: NewChoiceQuestion[]; leftOut?: LeftOut[] }>,
): Promise<{ added: number; leftOut: LeftOut[] }> {
  if (!(await repo.findProgramme(programmeId))) throw new MentorshipNotFoundError('programme')
  if (!storageKey.startsWith(mixedBankFolder(programmeId) + '/')) throw new MentorshipValidationError('that upload does not belong here')
  const bank = await repo.listBank(programmeId)
  const { questions, leftOut = [] } = await read({ label: 'Mixed question bank', existing: known(bank), room: MAX_BANK_PER_TOPIC })
  const { fresh, repeated } = dropRepeats(questions, bank)
  return { added: await repo.addBankQuestions(programmeId, null, fresh), leftOut: [...leftOut, ...inBank(repeated)] }
}

/** Clear a topic's spare questions (a wrong upload). Questions already in a quick check or an exam stay. */
export async function clearSpareBank(repo: ProgrammeRepository, programmeId: string, dayNumber: number): Promise<{ removed: number }> {
  if (!(await repo.findProgramme(programmeId))) throw new MentorshipNotFoundError('programme')
  assertTopic(dayNumber)
  return { removed: await repo.removeSpareBank(programmeId, dayNumber) }
}

export interface BankOverview {
  topics: (TopicBankSummary & { title: string | null })[]
  /** Questions in all the banks, and how many have a use. */
  total: number
  used: number
  /** Topics that have a bank. */
  topicsWithBank: number
  /** Uploaded questions still waiting for approval. */
  pending: number
  /** Of those waiting: sorted, translated and nothing doubted. */
  ready: number
  /** Of those waiting: not sorted and translated yet. The rest need a person to look. */
  toSort: number
  /** Spares waiting to be split into places that are still empty. */
  toSplit: number
  /** Places the banks are too small to fill. */
  short: Shortfall[]
  /** AI daily-quiz questions the next split would bring in for topics that are short. */
  fillable: number
  /** Every exam, topic by topic. */
  exams: ExamPlan[]
  /** Every bank question, for reading by topic and by exam. */
  questions: BankListItem[]
}

export interface BankListItem {
  id: string
  dayNumber: number | null
  text: string
  answer: string
  /** The exam day it is placed in, or null. */
  exam: number | null
  waiting: boolean
}

/** The Bank tab: every topic's count, and what the next split would do. */
export async function getBankOverview(repo: ProgrammeRepository, programmeId: string): Promise<BankOverview> {
  const [bank, days, locked, quiz] = await Promise.all([repo.listBank(programmeId), repo.listDays(programmeId), lockedExamUses(repo, programmeId), quizChoices(repo, programmeId)])
  const titles = new Map(days.map((d) => [d.dayNumber, /^Day \d+$/.test(d.title) ? null : d.title]))
  const dry = planSplit(bank, { locked, random: () => 0 })
  const topics = summarizeBank(bank).map((t) => ({ ...t, title: titles.get(t.dayNumber) ?? null }))
  return {
    topics,
    total: bank.length,
    pending: bank.filter((q) => q.pendingReview).length,
    ready: bank.filter((q) => q.pendingReview && q.dayNumber !== null && !q.mlNote && completeMl(q, q)).length,
    toSort: bank.filter((q) => q.pendingReview && !q.mlNote && !completeMl(q, q)).length,
    used: bank.filter((q) => q.use !== null).length,
    topicsWithBank: topics.filter((t) => t.total + t.waiting > 0).length,
    toSplit: dry.assign.length,
    short: dry.short,
    fillable: gapFill(bank, quiz).length,
    exams: examPlans(bank, { locked }),
    questions: bank.map((q) => ({ id: q.id, dayNumber: q.dayNumber, text: q.text, answer: q.options[q.correctIndex] ?? '', exam: examDayOf(q.use), waiting: Boolean(q.pendingReview) })),
  }
}

/** Exams students have already sat: their papers are final, so the split adds nothing to them. */
async function lockedExamUses(repo: ProgrammeRepository, programmeId: string): Promise<Set<string>> {
  const exams = await repo.listExams(programmeId)
  const counts = await Promise.all(exams.map((e) => repo.countExamAttempts(e.id)))
  return new Set(exams.filter((_, i) => counts[i] > 0).map((e) => `exam-${e.dayNumber}`))
}

export interface SplitResult {
  /** Questions that got a use in this run. */
  assigned: number
  /** Exams that got questions. */
  exams: number
  short: Shortfall[]
  /** AI quiz questions used for short topics: straight into the bank, or waiting for approval. */
  aiUsed: number
  aiWaiting: number
}

/** Daily-quiz questions that could stand in an exam: multiple choice only. */
const quizChoices = async (repo: ProgrammeRepository, programmeId: string) => (await repo.listQuizQuestions(programmeId)).filter((q) => q.answer === null)

/**
 * Where a topic has too few real questions, bring in its AI quiz questions. Ones staff already checked (day
 * saved, Malayalam approved) go straight in; the rest wait for approval like any upload.
 */
async function fillGaps(repo: ProgrammeRepository, programmeId: string): Promise<{ aiUsed: number; aiWaiting: number }> {
  const fill = gapFill(await repo.listBank(programmeId), await quizChoices(repo, programmeId))
  const groups = new Map<string, { dayNumber: number; approved: boolean; questions: NewChoiceQuestion[] }>()
  for (const q of fill) {
    const approved = q.checked && isApproved(q)
    const key = `${q.dayNumber}:${approved}`
    const group = groups.get(key) ?? { dayNumber: q.dayNumber, approved, questions: [] }
    group.questions.push({ text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation, ...mlFieldsOf(q) })
    groups.set(key, group)
  }
  const out = { aiUsed: 0, aiWaiting: 0 }
  for (const g of groups.values()) out[g.approved ? 'aiUsed' : 'aiWaiting'] += await repo.addBankQuestions(programmeId, g.dayNumber, g.questions, { approved: g.approved })
  return out
}

/**
 * Split the banks: each spare question gets ONE use (a day's quick check, or one exam) following the plan in
 * domain/question-split, and is copied there. Only what is still missing is filled, so running it again after more
 * uploads tops up; nothing already placed moves. A day's AI-drafted quick check is replaced the first time its
 * topic's bank questions arrive. An exam students have sat is never changed. Each exam's new questions are mixed.
 */
export async function splitQuestionBank(repo: ProgrammeRepository, programmeId: string, random: () => number = Math.random): Promise<SplitResult> {
  if (!(await repo.findProgramme(programmeId))) throw new MentorshipNotFoundError('programme')
  const ai = await fillGaps(repo, programmeId)
  const bank = await repo.listBank(programmeId)
  if (bank.length === 0) throw new MentorshipValidationError('upload the question banks first')
  const [exams, locked] = await Promise.all([repo.listExams(programmeId), lockedExamUses(repo, programmeId)])
  const examByDay = new Map(exams.map((e) => [e.dayNumber, e]))
  const plan = planSplit(bank, { locked, random })
  const byId = new Map(bank.map((q) => [q.id, q]))
  const copy = (id: string): NewChoiceQuestion => {
    const q = byId.get(id)!
    return { text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation, ...mlFieldsOf(q) }
  }

  const write: SplitWrite = { assign: [], exams: [] }
  const byExam = new Map<number, string[]>()
  for (const a of plan.assign) {
    const d = examDayOf(a.use)
    if (d !== null && examByDay.has(d)) byExam.set(d, [...(byExam.get(d) ?? []), a.id])
  }
  for (const [d, ids] of byExam) {
    const mixed = shuffle(ids, random)
    write.exams.push({ examId: examByDay.get(d)!.id, questions: mixed.map(copy) })
    for (const id of mixed) write.assign.push({ id, use: `exam-${d}` })
  }
  if (write.assign.length > 0) await repo.applySplit(write)
  return { assigned: write.assign.length, exams: write.exams.length, short: plan.short, ...ai }
}

export interface ExamFromBankResult {
  /** Questions copied into the exam in this run. */
  added: number
  /** Topics that ran out of approved questions (only topics inside this exam's range). */
  short: Shortfall[]
  /** Uploaded or collected questions of this exam's topics still waiting for approval, so left out. */
  waiting: number
}

/**
 * Fill ONE exam from the question bank. Only the topics the exam covers give questions (a 6–10 window takes days
 * 6–10 and nothing else), and each gives its share from the plan in domain/question-split: the same number per topic
 * for a 5-day window, the weighted share for a mega or the final. Approved, unused questions only; none repeats another
 * exam's. Run it again after more questions are approved and it tops up. An exam students have sat is never changed.
 */
export async function fillExamFromBank(repo: ProgrammeRepository, programmeId: string, examId: string, random: () => number = Math.random): Promise<ExamFromBankResult> {
  const exam = await repo.findExam(examId)
  if (!exam || exam.programmeId !== programmeId) throw new MentorshipNotFoundError('exam')
  const slot = slotForDay(exam.dayNumber)
  if (!slot) throw new MentorshipNotFoundError('exam')
  if ((await repo.countExamAttempts(examId)) > 0) throw new MentorshipValidationError('students have already sat this exam, so it cannot change')
  const bank = await repo.listBank(programmeId)
  const use = examUse(exam.dayNumber)
  // Every other exam is held back, so the plan places questions for this one only.
  const locked = new Set(examSlots().map((s) => examUse(s.dayNumber)).filter((u) => u !== use))
  const plan = planSplit(bank, { locked, random })
  const byId = new Map(bank.map((q) => [q.id, q]))
  const picked = shuffle(
    plan.assign.filter((a) => a.use === use && a.dayNumber >= slot.coversFrom && a.dayNumber <= slot.coversTo).map((a) => a.id),
    random,
  )
  const waiting = bank.filter((q) => q.pendingReview && q.dayNumber !== null && q.dayNumber >= slot.coversFrom && q.dayNumber <= slot.coversTo).length
  if (picked.length > 0) {
    const questions = picked.map((id): NewChoiceQuestion => {
      const q = byId.get(id)!
      return { text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation, ...mlFieldsOf(q) }
    })
    await repo.applySplit({ assign: picked.map((id) => ({ id, use })), exams: [{ examId, questions }] })
  }
  return { added: picked.length, short: plan.short.filter((s) => s.use === use), waiting }
}
