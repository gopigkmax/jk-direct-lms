/** Use-cases for the crash course: the banner, the topic list, and each topic's exam. */
import { normalizeNewQuestion, scoreAttempt } from '@/modules/tests/domain/mock-test'
import { SUBMIT_GRACE_SECONDS, secondsLeft } from '@/modules/tasks/domain/task'
import type { ExamQuestionView, TaskExamResult } from '@/modules/tasks/application/use-cases'
import {
  CrashCourseConflictError,
  CrashCourseNotFoundError,
  CrashCourseValidationError,
  MAX_TOPIC_QUESTIONS,
  countdownLabel,
  isLive,
  isOver,
  normalizeSettings,
  normalizeTopic,
  type CrashSettings,
} from '../domain/crash-course'
import { minutesFor, titleFromFile, topicKey, type ReadTopic } from '../domain/reading'
import type { CrashAttemptRow, CrashCourseRepository, CrashQuestionRow, CrashTopicRow } from './ports'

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
  | { state: 'running'; topic: CrashTopicRow; questions: ExamQuestionView[]; secondsLeft: number }
  | { state: 'done'; topic: CrashTopicRow; result: TaskExamResult; cleared: boolean }

async function mustFindTopic(repo: CrashCourseRepository, id: string) {
  const topic = await repo.findTopic(id)
  if (!topic) throw new CrashCourseNotFoundError('topic')
  return topic
}

function resultOf(questions: CrashQuestionRow[], attempt: CrashAttemptRow): TaskExamResult {
  // After the exam the questions are cleared: the score stays, the review is gone.
  if (questions.length === 0) return { score: attempt.score, total: attempt.total, correct: attempt.correct, wrong: attempt.wrong, unanswered: Math.max(0, attempt.total - attempt.correct - attempt.wrong), review: [] }
  const marked = scoreAttempt(questions, attempt.answers)
  return {
    ...marked,
    review: questions.map((q, i) => {
      const a = attempt.answers[i]
      return { text: q.text, options: q.options, correctIndex: q.correctIndex, chosen: typeof a === 'number' ? a : null, explanation: q.explanation }
    }),
  }
}

/** Questions leave the server only once the student has started, and the answers only after handing in. */
export async function getTopicExam(repo: CrashCourseRepository, topicId: string, appUserId: string, now: Date, today: string): Promise<CrashExamView> {
  const topic = await mustFindTopic(repo, topicId)
  const [course, questions, startedAt, attempt] = await Promise.all([repo.getCourse(), repo.listQuestions(topicId), repo.findStart(topicId, appUserId), repo.findAttempt(topicId, appUserId)])
  if (attempt) return { state: 'done', topic, result: resultOf(questions, attempt), cleared: questions.length === 0 }
  if (!isLive(course, today)) return { state: 'closed', topic }
  if (questions.length === 0) return { state: 'not_ready', topic }
  if (!startedAt) return { state: 'ready', topic }
  return { state: 'running', topic, questions: questions.map((q) => ({ id: q.id, text: q.text, options: q.options })), secondsLeft: secondsLeft(startedAt, topic.durationMinutes, now) }
}

export async function startTopicExam(repo: CrashCourseRepository, topicId: string, appUserId: string, now: Date, today: string): Promise<void> {
  const view = await getTopicExam(repo, topicId, appUserId, now, today)
  if (view.state === 'running') return
  if (view.state !== 'ready') throw new CrashCourseValidationError(view.state === 'done' ? 'you have already sat this exam' : 'this exam is not open')
  await repo.startTopic(topicId, appUserId)
}

export async function submitTopicExam(repo: CrashCourseRepository, topicId: string, appUserId: string, answers: unknown, now: Date): Promise<TaskExamResult> {
  const topic = await mustFindTopic(repo, topicId)
  const [questions, startedAt, attempt] = await Promise.all([repo.listQuestions(topicId), repo.findStart(topicId, appUserId), repo.findAttempt(topicId, appUserId)])
  if (attempt) throw new CrashCourseConflictError('you have already sat this exam')
  if (questions.length === 0) throw new CrashCourseValidationError('this exam has closed')
  if (!startedAt) throw new CrashCourseValidationError('start the exam first')
  if (!Array.isArray(answers)) throw new CrashCourseValidationError('answers are missing')
  // Same rule as the weekly exam: answers arriving after the limit (plus a short grace) do not count.
  const overTime = secondsLeft(startedAt, topic.durationMinutes + SUBMIT_GRACE_SECONDS / 60, now) === 0
  const clean = questions.map((_, i) => {
    const a = overTime ? null : answers[i]
    return typeof a === 'number' && Number.isInteger(a) ? a : null
  })
  const marked = scoreAttempt(questions, clean)
  await repo.saveAttempt({ topicId, appUserId, score: marked.score, total: marked.total, correct: marked.correct, wrong: marked.wrong, answers: clean })
  return resultOf(questions, { topicId, score: marked.score, total: marked.total, correct: marked.correct, wrong: marked.wrong, answers: clean })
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

export async function updateTopic(repo: CrashCourseRepository, id: string, input: Parameters<typeof normalizeTopic>[0]) {
  await mustFindTopic(repo, id)
  await repo.updateTopic(id, normalizeTopic(input))
}

export async function deleteTopic(repo: CrashCourseRepository, id: string): Promise<void> {
  const topic = await mustFindTopic(repo, id)
  if (topic.starts > 0) throw new CrashCourseConflictError('students have started this topic, so it cannot be removed')
  await repo.deleteTopic(id)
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
  let q
  try {
    q = normalizeNewQuestion(input)
  } catch (e) {
    throw new CrashCourseValidationError(e instanceof Error ? e.message : 'check the question')
  }
  return repo.addQuestion(id, q)
}

export async function deleteQuestion(repo: CrashCourseRepository, id: string, questionId: string): Promise<void> {
  await unlocked(repo, id)
  if (!(await repo.deleteQuestion(id, questionId))) throw new CrashCourseNotFoundError('question')
}

export interface ImportResult {
  /** Topics made or added to, with how many questions each got. */
  topics: { title: string; added: number; created: boolean }[]
  skipped: number
}

/**
 * A PDF (or photos, Word, Excel) was uploaded: `read` turns it into topics with their questions (the AI, behind
 * a port). A topic that already has that name gets the questions added; otherwise a new topic is made.
 * Topics students have started are left alone (their questions are locked).
 */
export async function importPapers(repo: CrashCourseRepository, filename: string, read: () => Promise<{ topics: ReadTopic[]; skipped: number }>): Promise<ImportResult> {
  const { topics: found, skipped } = await read()
  const result: ImportResult = { topics: [], skipped }
  for (const t of found) {
    const existing = (await repo.listTopics()).find((x) => topicKey(x.title) === topicKey(t.title))
    if (existing && existing.starts > 0) {
      result.skipped += t.questions.length
      continue
    }
    const topic = existing ?? (await repo.createTopic({ title: t.title || titleFromFile(filename), durationMinutes: minutesFor(t.questions.length) }))
    const have = await repo.listQuestions(topic.id)
    const seen = new Set(have.map((q) => topicKey(q.text)))
    let added = 0
    for (const q of t.questions) {
      if (have.length + added >= MAX_TOPIC_QUESTIONS || seen.has(topicKey(q.text))) {
        result.skipped += 1
        continue
      }
      await repo.addQuestion(topic.id, q)
      seen.add(topicKey(q.text))
      added += 1
    }
    // A topic new from this file is timed by what it now holds; an older one keeps the director's time.
    if (!existing) await repo.updateTopic(topic.id, { title: topic.title, durationMinutes: minutesFor(added) })
    result.topics.push({ title: topic.title, added, created: !existing })
  }
  return result
}
