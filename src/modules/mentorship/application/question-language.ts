/**
 * Putting questions into two languages and having staff approve them: the bank's fresh uploads (which are
 * also sorted into topics here), an exam's questions and a day's quick check.
 */
import { completeMl, fingerprint, isApproved, type MlFields } from '../domain/bilingual'
import { normalizeChoiceQuestion } from '../domain/choice-question'
import { MentorshipConflictError, MentorshipNotFoundError, MentorshipValidationError } from '../domain/programme'
import { PROGRAMME_DAYS } from '../domain/schedule'
import type { TopicForSorting } from '../domain/translation'
import type { ProgrammeRepository, QuestionAi } from './ports'

export type QuestionScope = { kind: 'bank' } | { kind: 'exam'; examId: string } | { kind: 'day'; dayNumber: number }

/** How many questions one request translates: small enough that no request runs for long. */
export const TRANSLATE_BATCH = 12

export interface ReviewItem extends Required<MlFields> {
  id: string
  /** The topic (bank and day questions); null = not sorted into one yet. */
  dayNumber: number | null
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
  approved: boolean
  /** A bank upload nobody has approved yet: the split leaves it alone. */
  pending: boolean
}

interface Row extends MlFields {
  id: string
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
  answer?: string | null
  dayNumber?: number | null
  pendingReview?: boolean
}

async function rowsIn(repo: ProgrammeRepository, programmeId: string, scope: QuestionScope): Promise<Row[]> {
  if (scope.kind === 'bank') {
    if (!(await repo.findProgramme(programmeId))) throw new MentorshipNotFoundError('programme')
    return (await repo.listBank(programmeId)).filter((q) => q.pendingReview)
  }
  if (scope.kind === 'exam') {
    const exam = await repo.findExam(scope.examId)
    if (!exam || exam.programmeId !== programmeId) throw new MentorshipNotFoundError('exam')
    return repo.listQuestions(exam.id)
  }
  const day = await repo.findDay(programmeId, scope.dayNumber)
  // Old fill-in-the-blank questions have no options to translate.
  return day ? (await repo.listDayQuestions(day.id)).filter((q) => q.answer === null).map((q) => ({ ...q, dayNumber: scope.dayNumber })) : []
}

const toItem = (q: Row): ReviewItem => ({
  id: q.id,
  dayNumber: q.dayNumber ?? null,
  text: q.text,
  options: q.options,
  correctIndex: q.correctIndex,
  explanation: q.explanation,
  textMl: q.textMl ?? null,
  optionsMl: q.optionsMl ?? [],
  explanationMl: q.explanationMl ?? null,
  mlApprovedFor: q.mlApprovedFor ?? null,
  mlNote: q.mlNote ?? null,
  approved: isApproved(q) && !q.pendingReview,
  pending: Boolean(q.pendingReview),
})

export async function listReviewQuestions(repo: ProgrammeRepository, programmeId: string, scope: QuestionScope): Promise<ReviewItem[]> {
  return (await rowsIn(repo, programmeId, scope)).map(toItem)
}

/** Topics a mixed upload can be sorted into: days that have a real name. */
export async function topicsForSorting(repo: ProgrammeRepository, programmeId: string): Promise<TopicForSorting[]> {
  return (await repo.listDays(programmeId))
    .filter((d) => !/^Day \d+$/.test(d.title))
    .map((d) => ({ dayNumber: d.dayNumber, title: d.title, titleMl: d.titleMl, keyFacts: d.keyFacts }))
}

/**
 * Translate the next few questions that have no complete Malayalam yet, sorting unsorted bank questions into
 * topics on the way. Call again while `remaining` is above 0 and `translated` is too.
 */
export async function prepareQuestions(
  repo: ProgrammeRepository,
  ai: QuestionAi,
  programmeId: string,
  scope: QuestionScope,
  actorId: string | null,
): Promise<{ translated: number; sorted: number; remaining: number }> {
  // Ones that failed before go last, so they cannot hold up the rest.
  const waiting = (await rowsIn(repo, programmeId, scope)).filter((q) => !completeMl(q, q)).sort((a, b) => Number(Boolean(a.mlNote)) - Number(Boolean(b.mlNote)))
  const batch = waiting.slice(0, TRANSLATE_BATCH)
  if (batch.length === 0) return { translated: 0, sorted: 0, remaining: 0 }

  const unsorted = scope.kind === 'bank' ? batch.filter((q) => q.dayNumber == null) : []
  const topics = unsorted.length > 0 ? await topicsForSorting(repo, programmeId) : []
  const [translations, days] = await Promise.all([
    ai.translate(batch.map((q) => ({ text: q.text, options: q.options, explanation: q.explanation })), actorId),
    topics.length > 0 ? ai.sort(topics, unsorted, actorId) : Promise.resolve([] as (number | null)[]),
  ])
  const dayFor = new Map(unsorted.map((q, i) => [q.id, days[i] ?? null]))

  let translated = 0
  let sorted = 0
  for (const [i, q] of batch.entries()) {
    const t = translations[i]
    const day = dayFor.get(q.id) ?? null
    if (day !== null) sorted += 1
    if (t?.ml) translated += 1
    await repo.updateQuestion(scope.kind, q.id, {
      ...(day !== null ? { dayNumber: day } : {}),
      ...(t?.ml
        ? { text: t.text, options: t.options, explanation: t.explanation, textMl: t.ml.text, optionsMl: t.ml.options, explanationMl: t.ml.explanation, mlNote: t.note, mlApprovedFor: null }
        : { mlNote: t?.note ?? 'not translated: try again' }),
    })
  }
  return { translated, sorted, remaining: waiting.length - translated }
}

export interface ReviewInput {
  text?: string
  options?: string[]
  correctIndex?: number
  explanation?: string | null
  textMl?: string | null
  optionsMl?: string[]
  explanationMl?: string | null
  dayNumber?: number | null
  approve?: boolean
}

/** Staff correct one question (either language, the right answer, its topic) and, with `approve`, sign it off. */
export async function reviewQuestion(repo: ProgrammeRepository, programmeId: string, scope: QuestionScope, id: string, input: ReviewInput): Promise<ReviewItem> {
  const row = (await rowsIn(repo, programmeId, scope)).find((q) => q.id === id)
  if (!row) throw new MentorshipNotFoundError('question')
  const english = normalizeChoiceQuestion({
    text: input.text ?? row.text,
    options: input.options ?? row.options,
    correctIndex: input.correctIndex ?? row.correctIndex,
    explanation: input.explanation === undefined ? row.explanation : input.explanation,
  })
  const answerChanged = english.correctIndex !== row.correctIndex || english.text !== row.text || english.options.join('\n') !== row.options.join('\n')
  if (scope.kind === 'exam' && answerChanged && (await repo.countExamAttempts(scope.examId)) > 0) {
    throw new MentorshipConflictError('students have already sat this exam, so only the Malayalam can change')
  }
  let dayNumber = row.dayNumber ?? null
  if (scope.kind === 'bank' && input.dayNumber !== undefined) {
    dayNumber = input.dayNumber
    if (dayNumber !== null && (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > PROGRAMME_DAYS)) throw new MentorshipValidationError(`topic must be a day from 1 to ${PROGRAMME_DAYS}`)
  }
  const draft = {
    textMl: input.textMl === undefined ? (row.textMl ?? null) : input.textMl,
    optionsMl: input.optionsMl ?? row.optionsMl ?? [],
    explanationMl: input.explanationMl === undefined ? (row.explanationMl ?? null) : input.explanationMl,
  }
  const ml = completeMl(english, draft)
  if (input.approve) {
    if (!ml) throw new MentorshipValidationError('fill in the Malayalam question and all four options before approving')
    if (scope.kind === 'bank' && dayNumber === null) throw new MentorshipValidationError('choose a topic before approving')
  }
  const patch = {
    ...english,
    textMl: ml?.text ?? draft.textMl,
    optionsMl: ml?.options ?? draft.optionsMl,
    explanationMl: ml ? ml.explanation : draft.explanationMl,
    ...(scope.kind === 'bank' ? { dayNumber } : {}),
    ...(input.approve ? { mlApprovedFor: fingerprint(english), mlNote: null, ...(scope.kind === 'bank' ? { pendingReview: false } : {}) } : { mlApprovedFor: null }),
  }
  await repo.updateQuestion(scope.kind, id, patch)
  return toItem({ ...row, ...patch })
}

/** Approve everything that has a complete translation with nothing flagged (and, in the bank, a topic). */
export async function approveAllQuestions(repo: ProgrammeRepository, programmeId: string, scope: QuestionScope): Promise<{ approved: number; left: number }> {
  const rows = (await rowsIn(repo, programmeId, scope)).filter((q) => q.pendingReview || !isApproved(q))
  let approved = 0
  for (const q of rows) {
    if (q.mlNote || !completeMl(q, q) || (scope.kind === 'bank' && q.dayNumber == null)) continue
    await repo.updateQuestion(scope.kind, q.id, { mlApprovedFor: fingerprint(q), ...(scope.kind === 'bank' ? { pendingReview: false } : {}) })
    approved += 1
  }
  return { approved, left: rows.length - approved }
}

/** Throw away a bank upload nobody approved. */
export async function removeBankQuestion(repo: ProgrammeRepository, programmeId: string, id: string) {
  const row = (await rowsIn(repo, programmeId, { kind: 'bank' })).find((q) => q.id === id)
  if (!row) throw new MentorshipNotFoundError('question')
  await repo.deleteBankQuestion(id)
}
