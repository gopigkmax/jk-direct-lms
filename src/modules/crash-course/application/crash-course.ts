/** Use-cases for the crash course: the banner, the topic list, and each topic's exam. */
import { normalizeNewQuestion, scoreAttempt } from '@/modules/tests/domain/mock-test'
import { completeMl, type MlText } from '@/modules/mentorship/domain/bilingual'
import { SUBMIT_GRACE_SECONDS } from '@/modules/tasks/domain/task'
import { MAX_TICK_SECONDS, tickIncrement } from '@/modules/mentorship/domain/gamification'
import type { ExamQuestionView, TaskExamResult } from '@/modules/tasks/application/use-cases'
import {
  CrashCourseConflictError,
  CrashCourseNotFoundError,
  CrashCourseValidationError,
  MAX_TOPIC_QUESTIONS,
  askedQuestions,
  countdownLabel,
  isLive,
  isOver,
  normalizeQuestionLimit,
  normalizeSettings,
  normalizeTopic,
  orderByFiles,
  secondsLeft,
  secondsTaken,
  type CrashSettings,
} from '../domain/crash-course'
import { minutesFor, titleFromFile, topicKey, type ReadTopic } from '../domain/reading'
import { planMerge } from '../domain/repeats'
import type { CrashAttemptRow, CrashCourseRepository, CrashQuestionRow, CrashRepeatFinder, CrashTopicRow, CrashTranslator } from './ports'

/** Where an uploaded file is kept just long enough to be read (then deleted). */
export const CRASH_UPLOAD_FOLDER = 'crash-course/uploads'

// ── the banner on Home ───────────────────────────────────────────────────────

export interface CrashBanner {
  heading: string
  subtitle: string | null
  countdown: string | null
}

/**
 * What Home shows: null unless the course is switched on and the exam night has not passed.
 * The first look after the exam also clears the questions (the uploaded papers are already gone).
 */
export async function getBanner(repo: CrashCourseRepository, today: string): Promise<CrashBanner | null> {
  const course = await repo.getCourse()
  if (isOver(course, today) && !course.clearedAt) await repo.clearQuestions()
  if (!isLive(course, today)) return null
  return { heading: course.heading, subtitle: course.subtitle, countdown: countdownLabel(course.examOn, today) }
}

// ── the topic list ───────────────────────────────────────────────────────────

export interface TopicCard {
  topic: CrashTopicRow
  /** Their own result on it, once handed in. */
  score: { score: number; total: number } | null
  started: boolean
}

export interface CrashBoard {
  course: CrashSettings & { countdown: string | null }
  /** Students see the topics only while this is true; managers always can. */
  live: boolean
  over: boolean
  topics: TopicCard[]
}

export async function getBoard(repo: CrashCourseRepository, appUserId: string | null, today: string): Promise<CrashBoard> {
  const course = await repo.getCourse()
  const [topics, attempts] = await Promise.all([repo.listTopics(), appUserId ? repo.listAttempts(appUserId) : Promise.resolve([] as CrashAttemptRow[])])
  const byTopic = new Map(attempts.map((a) => [a.topicId, a]))
  const starts = appUserId ? await Promise.all(topics.map((t) => repo.findStart(t.id, appUserId))) : []
  return {
    course: { enabled: course.enabled, heading: course.heading, subtitle: course.subtitle, examOn: course.examOn, countdown: countdownLabel(course.examOn, today) },
    live: isLive(course, today),
    over: isOver(course, today),
    topics: topics.map((topic, i) => {
      const a = byTopic.get(topic.id)
      return { topic, score: a ? { score: a.score, total: a.total } : null, started: !!starts[i] }
    }),
  }
}

// ── one topic's exam ─────────────────────────────────────────────────────────

export type CrashExamView =
  | { state: 'closed' | 'not_ready' | 'ready'; topic: CrashTopicRow }
  | { state: 'running'; topic: CrashTopicRow; questions: (ExamQuestionView & { ml?: MlText })[]; secondsLeft: number }
  | { state: 'done'; topic: CrashTopicRow; result: CrashResult; cleared: boolean; /** May write it again for practice. */ reattempt: boolean }

export type CrashResult = Omit<TaskExamResult, 'review'> & { secondsTaken: number | null; review: (TaskExamResult['review'][number] & { ml?: MlText })[] }

/** The Malayalam of a question, when it is whole. */
export const mlOf = (q: CrashQuestionRow): MlText | undefined => completeMl(q, q) ?? undefined

async function mustFindTopic(repo: CrashCourseRepository, id: string) {
  const topic = await repo.findTopic(id)
  if (!topic) throw new CrashCourseNotFoundError('topic')
  return topic
}

function resultOf(questions: CrashQuestionRow[], attempt: CrashAttemptRow): CrashResult {
  // After the exam the questions are cleared: the score stays, the review is gone.
  if (questions.length === 0) return { score: attempt.score, total: attempt.total, correct: attempt.correct, wrong: attempt.wrong, unanswered: Math.max(0, attempt.total - attempt.correct - attempt.wrong), review: [], secondsTaken: attempt.secondsTaken }
  const marked = scoreAttempt(questions, attempt.answers)
  return {
    ...marked,
    secondsTaken: attempt.secondsTaken,
    review: questions.map((q, i) => {
      const a = attempt.answers[i]
      return { text: q.text, options: q.options, correctIndex: q.correctIndex, chosen: typeof a === 'number' ? a : null, explanation: q.explanation, ml: mlOf(q) }
    }),
  }
}

/** Questions leave the server only once the student has started, and the answers only after handing in. */
export async function getTopicExam(repo: CrashCourseRepository, topicId: string, appUserId: string, now: Date, today: string): Promise<CrashExamView> {
  const topic = await mustFindTopic(repo, topicId)
  const [course, all, start, attempt] = await Promise.all([repo.getCourse(), repo.listQuestions(topicId), repo.findStart(topicId, appUserId), repo.findAttempt(topicId, appUserId)])
  const questions = askedQuestions(all, topic.questionLimit)
  if (attempt) return { state: 'done', topic, result: resultOf(questions, attempt), cleared: questions.length === 0, reattempt: questions.length > 0 && isLive(course, today) }
  if (!isLive(course, today)) return { state: 'closed', topic }
  if (questions.length === 0) return { state: 'not_ready', topic }
  if (!start) return { state: 'ready', topic }
  return { state: 'running', topic, questions: questions.map(toExamQuestion), secondsLeft: secondsLeft(topic.durationMinutes, start.activeSeconds) }
}

/** A question as it is asked: no right answer, no explanation. */
function toExamQuestion(q: CrashQuestionRow) {
  const ml = mlOf(q)
  return { id: q.id, text: q.text, options: q.options, ml: ml && { ...ml, explanation: null } }
}

/**
 * Writing a handed-in exam again, for practice. It happens wholly in the browser: nothing is marked, saved or
 * published, so the first hand-in stays the only result.
 */
export async function getPracticeExam(repo: CrashCourseRepository, topicId: string, appUserId: string, today: string) {
  const topic = await mustFindTopic(repo, topicId)
  const [course, all, attempt] = await Promise.all([repo.getCourse(), repo.listQuestions(topicId), repo.findAttempt(topicId, appUserId)])
  const questions = askedQuestions(all, topic.questionLimit)
  if (!attempt || !isLive(course, today) || questions.length === 0) return null
  return { topic, questions: questions.map(toExamQuestion) }
}

/**
 * The exam screen's heartbeat: the seconds it was open. The clock runs on these alone, so leaving the screen
 * pauses it. Asked with 0 on opening, to learn the time left.
 */
export async function tickTopicExam(repo: CrashCourseRepository, topicId: string, appUserId: string, seconds: unknown, now: Date, today: string): Promise<{ secondsLeft: number }> {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new CrashCourseValidationError('seconds must be a number')
  const topic = await mustFindTopic(repo, topicId)
  const [course, start, attempt] = await Promise.all([repo.getCourse(), repo.findStart(topicId, appUserId), repo.findAttempt(topicId, appUserId)])
  if (attempt || !start || !isLive(course, today)) return { secondsLeft: 0 }
  return { secondsLeft: secondsLeft(topic.durationMinutes, await repo.addActiveSeconds(topicId, appUserId, seconds, now)) }
}

export async function startTopicExam(repo: CrashCourseRepository, topicId: string, appUserId: string, now: Date, today: string): Promise<void> {
  const view = await getTopicExam(repo, topicId, appUserId, now, today)
  if (view.state === 'running') return
  if (view.state !== 'ready') throw new CrashCourseValidationError(view.state === 'done' ? 'you have already sat this exam' : 'this exam is not open')
  await repo.startTopic(topicId, appUserId)
}

export async function submitTopicExam(repo: CrashCourseRepository, topicId: string, appUserId: string, answers: unknown, now: Date): Promise<CrashResult> {
  const topic = await mustFindTopic(repo, topicId)
  const [all, start, attempt] = await Promise.all([repo.listQuestions(topicId), repo.findStart(topicId, appUserId), repo.findAttempt(topicId, appUserId)])
  const questions = askedQuestions(all, topic.questionLimit)
  if (attempt) throw new CrashCourseConflictError('you have already sat this exam')
  if (questions.length === 0) throw new CrashCourseValidationError('this exam has closed')
  if (!start) throw new CrashCourseValidationError('start the exam first')
  if (!Array.isArray(answers)) throw new CrashCourseValidationError('answers are missing')
  // Same rule as the weekly exam: answers arriving after the limit (plus a short grace) do not count.
  // The time used is what the exam screen was open: the counted seconds, plus those since the last heartbeat.
  const used = start.activeSeconds + (start.lastTickAt ? tickIncrement(MAX_TICK_SECONDS, now.getTime() - start.lastTickAt.getTime()) : 0)
  const overTime = used > topic.durationMinutes * 60 + SUBMIT_GRACE_SECONDS
  const clean = questions.map((_, i) => {
    const a = overTime ? null : answers[i]
    return typeof a === 'number' && Number.isInteger(a) ? a : null
  })
  const marked = scoreAttempt(questions, clean)
  const attempted = { topicId, score: marked.score, total: marked.total, correct: marked.correct, wrong: marked.wrong, answers: clean, secondsTaken: secondsTaken(used, topic.durationMinutes) }
  await repo.saveAttempt({ appUserId, ...attempted })
  return resultOf(questions, attempted)
}

// ── the director ─────────────────────────────────────────────────────────────

export async function saveCourse(repo: CrashCourseRepository, input: Parameters<typeof normalizeSettings>[0]): Promise<CrashSettings> {
  const next = normalizeSettings(input, await repo.getCourse())
  await repo.saveSettings(next)
  return next
}

export async function createTopic(repo: CrashCourseRepository, input: Parameters<typeof normalizeTopic>[0]) {
  return repo.createTopic(normalizeTopic(input))
}

export async function updateTopic(repo: CrashCourseRepository, id: string, input: Parameters<typeof normalizeTopic>[0] & { questionLimit?: unknown }) {
  const topic = await mustFindTopic(repo, id)
  const limit = input.questionLimit === undefined ? topic.questionLimit : normalizeQuestionLimit(input.questionLimit)
  // Answers are kept by position, so how many are asked can't change under a running or handed-in paper.
  if (limit !== topic.questionLimit && topic.starts > 0) throw new CrashCourseConflictError('students have started this topic, so the number of questions is locked')
  await repo.updateTopic(id, { ...normalizeTopic(input), questionLimit: limit })
}

/** Removing a topic takes its questions, and any results on it, with it (the screen says so first). */
export async function deleteTopic(repo: CrashCourseRepository, id: string): Promise<CrashTopicRow> {
  const topic = await mustFindTopic(repo, id)
  await repo.deleteTopic(id)
  return topic
}

/**
 * Takes back everything read from one uploaded file: its questions, and the topics left with none.
 * A started topic that also holds other questions is refused: removing some would shift its answers.
 */
export async function removeFile(repo: CrashCourseRepository, filename: string): Promise<{ questions: number; topics: number }> {
  if (!filename) throw new CrashCourseValidationError('which file?')
  const found: { topic: CrashTopicRow; ids: string[]; whole: boolean }[] = []
  for (const topic of await repo.listTopics()) {
    const all = await repo.listQuestions(topic.id)
    const ids = all.filter((q) => q.sourceFile === filename).map((q) => q.id)
    if (ids.length === 0) continue
    const whole = ids.length === all.length
    if (!whole && topic.starts > 0) throw new CrashCourseConflictError(`students have started “${topic.title}”, which also has other questions. Remove that topic itself instead.`)
    found.push({ topic, ids, whole })
  }
  if (found.length === 0) throw new CrashCourseNotFoundError('file')
  let questions = 0
  let topics = 0
  for (const f of found) {
    questions += f.ids.length
    if (f.whole) {
      await repo.deleteTopic(f.topic.id)
      topics += 1
    } else for (const id of f.ids) await repo.deleteQuestion(f.topic.id, id)
  }
  return { questions, topics }
}

/** Once anyone has started, the questions stay as they are: answers are kept by position. */
async function unlocked(repo: CrashCourseRepository, id: string) {
  const topic = await mustFindTopic(repo, id)
  if (topic.starts > 0) throw new CrashCourseConflictError('students have started this topic, so its questions are locked')
  return topic
}

export async function getTopicForStaff(repo: CrashCourseRepository, id: string) {
  const topic = await mustFindTopic(repo, id)
  return { topic, questions: await repo.listQuestions(id) }
}

export async function addQuestion(repo: CrashCourseRepository, id: string, input: Parameters<typeof normalizeNewQuestion>[0]) {
  const topic = await unlocked(repo, id)
  if (topic.questions >= MAX_TOPIC_QUESTIONS) throw new CrashCourseValidationError('this topic already has as many questions as it can hold')
  return repo.addQuestion(id, cleanQuestion(input))
}

function cleanQuestion(input: Parameters<typeof normalizeNewQuestion>[0]) {
  try {
    return normalizeNewQuestion(input)
  } catch (e) {
    throw new CrashCourseValidationError(e instanceof Error ? e.message : 'check the question')
  }
}

export async function editQuestion(repo: CrashCourseRepository, id: string, questionId: string, input: Parameters<typeof normalizeNewQuestion>[0]): Promise<void> {
  await unlocked(repo, id)
  if (!(await repo.updateQuestion(id, questionId, { ...cleanQuestion(input), checkAnswer: false, textMl: null, optionsMl: [], explanationMl: null, mlNote: null }))) throw new CrashCourseNotFoundError('question')
}

export async function deleteQuestion(repo: CrashCourseRepository, id: string, questionId: string): Promise<void> {
  await unlocked(repo, id)
  if (!(await repo.deleteQuestion(id, questionId))) throw new CrashCourseNotFoundError('question')
}

/** Topics can be put in any order at any time: no answer depends on it. */
export async function reorderTopics(repo: CrashCourseRepository, ids: unknown): Promise<void> {
  const have = (await repo.listTopics()).map((t) => t.id)
  if (!Array.isArray(ids) || ids.length !== have.length || new Set(ids).size !== ids.length || !have.every((id) => ids.includes(id))) throw new CrashCourseValidationError('the topics have changed: reload the page')
  await repo.reorderTopics(ids as string[])
}

/** The order a topic asks its uploaded files in. Locked once started, like the questions themselves. */
export async function reorderFiles(repo: CrashCourseRepository, id: string, files: unknown): Promise<void> {
  await unlocked(repo, id)
  if (!Array.isArray(files) || files.some((f) => typeof f !== 'string')) throw new CrashCourseValidationError('which order?')
  await repo.reorderQuestions(id, orderByFiles(await repo.listQuestions(id), files as string[]))
}

/**
 * Removes questions that repeat an earlier one in the topic. Where the two are the same question in the two
 * languages, the kept one takes its Malayalam from the printed paper.
 */
export async function mergeRepeats(repo: CrashCourseRepository, finder: CrashRepeatFinder, id: string, actorId: string | null, /** An upload may only take out what it has just added. */ only?: ReadonlySet<string>): Promise<{ removed: number; paired: number }> {
  await unlocked(repo, id)
  const questions = await repo.listQuestions(id)
  if (questions.length < 2) return { removed: 0, paired: 0 }
  const repeats = await finder.find(questions.map(({ text, options }) => ({ text, options })), actorId)
  // Looking takes a while: someone may have started meanwhile.
  await unlocked(repo, id)
  const plan = planMerge(questions, repeats)
  for (const p of plan.pair) {
    const kept = questions.find((q) => q.id === p.id)!
    await repo.saveTranslation(kept, { ...p.sides, mlNote: null })
  }
  const remove = only ? plan.remove.filter((q) => only.has(q)) : plan.remove
  for (const questionId of remove) await repo.deleteQuestion(id, questionId)
  return { removed: remove.length, paired: plan.pair.length }
}

/** The director lets one student sit a topic again: their marks on it are gone. */
export async function resetAttempt(repo: CrashCourseRepository, topicId: string, appUserId: string): Promise<CrashTopicRow> {
  const topic = await mustFindTopic(repo, topicId)
  if (!(await repo.resetAttempt(topicId, appUserId))) throw new CrashCourseNotFoundError('attempt')
  return topic
}

export interface ImportResult {
  /** Topics made or added to, with how many questions each got. */
  topics: { title: string; added: number; created: boolean }[]
  skipped: number
  /** Questions that were already there, in either language. */
  repeated: number
  /** Pages of the file the AI could not read; their questions are not in. */
  unreadPages: number[]
}

/**
 * A PDF (or photos, Word, Excel) was uploaded: `read` turns it into topics with their questions (the AI, behind
 * a port). A topic that already has that name gets the questions added; otherwise a new topic is made.
 * Topics students have started are left alone (their questions are locked).
 */
export async function importPapers(
  repo: CrashCourseRepository,
  filename: string,
  read: () => Promise<{ topics: ReadTopic[]; skipped: number; unreadPages?: number[] }>,
  /** What the director chose at upload, for the topics this file makes. Empty = all questions, about a minute each. */
  choice: { questionLimit?: unknown; durationMinutes?: unknown } = {},
  /** Takes out what the file repeats (the other language, a second copy). */
  repeats?: { finder: CrashRepeatFinder; actorId: string | null },
): Promise<ImportResult> {
  const limit = normalizeQuestionLimit(choice.questionLimit)
  const chosenMinutes = String(choice.durationMinutes ?? '').trim() === '' ? null : normalizeTopic({ title: 'x', durationMinutes: choice.durationMinutes }).durationMinutes
  const { topics: found, skipped, unreadPages = [] } = await read()
  const result: ImportResult = { topics: [], skipped, repeated: 0, unreadPages }
  for (const t of found) {
    const existing = (await repo.listTopics()).find((x) => topicKey(x.title) === topicKey(t.title))
    if (existing && existing.starts > 0) {
      result.skipped += t.questions.length
      continue
    }
    const topic = existing ?? (await repo.createTopic({ title: t.title || titleFromFile(filename), durationMinutes: minutesFor(t.questions.length) }))
    const have = await repo.listQuestions(topic.id)
    const before = new Set(have.map((q) => q.id))
    const seen = new Set(have.flatMap((q) => [q.text, q.textMl ?? q.text].map(topicKey)))
    let added = 0
    for (const q of t.questions) {
      if (have.length + added >= MAX_TOPIC_QUESTIONS || seen.has(topicKey(q.text))) {
        result.skipped += 1
        continue
      }
      await repo.addQuestion(topic.id, { ...q, sourceFile: filename })
      seen.add(topicKey(q.text))
      added += 1
    }
    if (repeats && added > 0) {
      // If the check fails the questions stay; the director can run it again from the topic.
      const merged = await mergeRepeats(repo, repeats.finder, topic.id, repeats.actorId, new Set((await repo.listQuestions(topic.id)).filter((q) => !before.has(q.id)).map((q) => q.id))).catch(() => ({ removed: 0 }))
      added = Math.max(0, added - merged.removed)
      result.repeated += merged.removed
    }
    // A topic new from this file is timed by what it now holds; an older one keeps the director's time.
    if (!existing) await repo.updateTopic(topic.id, { title: topic.title, durationMinutes: chosenMinutes ?? minutesFor(Math.min(added, limit ?? added)), questionLimit: limit })
    result.topics.push({ title: topic.title, added, created: !existing })
  }
  return result
}

/** Small enough that no one request runs for long. */
export const TRANSLATE_BATCH = 8

/**
 * Puts the next few questions without Malayalam into both languages (a question typed or read in Malayalam
 * gets its English). Call again while `remaining` and `translated` are both above 0.
 */
export async function translateQuestions(repo: CrashCourseRepository, ai: CrashTranslator, actorId: string | null): Promise<{ translated: number; remaining: number }> {
  const all: CrashQuestionRow[] = []
  for (const t of await repo.listTopics()) all.push(...(await repo.listQuestions(t.id)))
  // Ones that failed before go last, so they cannot hold up the rest.
  const waiting = all.filter((q) => !mlOf(q)).sort((a, b) => Number(!!a.mlNote) - Number(!!b.mlNote))
  const batch = waiting.slice(0, TRANSLATE_BATCH)
  if (batch.length === 0) return { translated: 0, remaining: 0 }
  const out = await ai.translate(batch.map((q) => ({ text: q.text, options: q.options, explanation: q.explanation })), actorId)
  let translated = 0
  for (const [i, q] of batch.entries()) {
    const t = out[i]
    if (t?.ml) translated += 1
    await repo.saveTranslation(q, t?.ml ? { text: t.text, options: t.options, explanation: t.explanation, textMl: t.ml.text, optionsMl: t.ml.options, explanationMl: t.ml.explanation, mlNote: t.note } : { mlNote: t?.note ?? 'not translated: try again' })
  }
  return { translated, remaining: waiting.length - translated }
}
