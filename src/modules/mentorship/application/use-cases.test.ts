import { describe, expect, it, vi } from 'vitest'
import type { DayContentReader, ProgrammeRepository } from './ports'
import type { DayCheckRow } from '../domain/programme'
import { tickIncrement } from '../domain/gamification'
import {
  listStudentAnalyses,
  acknowledgeFacts,
  authoriseFile,
  enrolStudent,
  removeStudent,
  generateDayContent,
  addDayQuestion,
  deleteDayQuestion,
  getDayQuiz,
  getDayView,
  getDirectorDayView,
  getDirectorJourney,
  getExamForTaking,
  getExamResult,
  getJourney,
  getMissedDays,
  readExamPaper,
  saveExamPaper,
  examPaperFolder,
  prepareUpload,
  removeTeacherFile,
  saveDayContent,
  getRevision,
  listStudentTracks,
  markDayRead,
  submitDayCheck,
  submitExam,
  submitRevision,
  tickDay,
} from './use-cases'

interface Options {
  /** How many days exist (each with the same kind of bank). Default 1. */
  days?: number
  /** How many questions the day's bank has (the quiz asks 5 of them). */
  bank?: number
  /** Days staff have NOT saved yet (students must not see them). Every other day is saved. */
  unsaved?: number[]
}

/**
 * A tiny in-memory repo: programme p1, student "u1", day 1 with a question bank (every correct answer is option 0),
 * an exam on day 5. A second and third student can be added to the batch with `others`.
 */
function fakeRepo(options: Options = {}) {
  const enrolments: { id: string; programmeId: string; appUserId: string; startsOn: string; status: string }[] = []
  const attempts: { examId: string; enrolmentId: string; score: number; total: number; correct: number; wrong: number; answers: (number | null)[]; id: string; createdAt: Date }[] = []
  const checks: (DayCheckRow & { appUserId?: string })[] = []
  const reads = new Set<number>()
  const examQs = [
    { id: 'q1', examId: 'e5', position: 1, text: 'Q1', options: ['a', 'b'], correctIndex: 0, explanation: 'because' },
    { id: 'q2', examId: 'e5', position: 2, text: 'Q2', options: ['a', 'b'], correctIndex: 1, explanation: null },
  ]
  const dayQs = Array.from({ length: options.bank ?? 5 }, (_, i) => ({ id: `d1q${i}`, dayId: 'day1', position: i, text: `DQ${i} is _____.`, options: [] as string[], correctIndex: 0, answer: 'yes' as string | null, acceptedAnswers: [] as string[], explanation: null as string | null }))
  const dayRows = Array.from({ length: options.days ?? 1 }, (_, i) => ({ id: `day${i + 1}`, programmeId: 'p1', dayNumber: i + 1, title: `Day ${i + 1}`, titleMl: null, notes: null, keyFacts: [] as string[], aiGeneratedAt: null, savedAt: (options.unsaved ?? []).includes(i + 1) ? null : new Date(0) }))
  const generated: unknown[] = []
  const active = new Map<number, { seconds: number; lastTick: Date | null }>()
  const factsAck = new Map<number, Date>()
  const uploads: { appUserId: string; dayNumber: number; on: string }[] = []
  const others: { appUserId: string; name: string; dayNumber: number; passedOn: string; score: number; total?: number; studySeconds: number | null }[] = []
  const repo = {
    findProgramme: async (id: string) => (id === 'p1' ? { id: 'p1', title: 'LDC', targetExam: null, description: null, published: true, createdAt: new Date(0) } : null),
    findPersonByEmail: async (email: string) => (email === 'a@b.com' ? { id: 'u1', email, name: 'A' } : null),
    findActiveEnrolment: async (id: string) => enrolments.find((e) => e.appUserId === id && e.status === 'active') ?? null,
    // Like the database: one place per person per programme, re-opened when they come back.
    createEnrolment: async (d: { programmeId: string; appUserId: string; startsOn: string }) => {
      const old = enrolments.find((e) => e.programmeId === d.programmeId && e.appUserId === d.appUserId)
      if (old) return Object.assign(old, { status: 'active', startsOn: d.startsOn })
      const e = { id: 'en1', status: 'active', ...d }
      enrolments.push(e)
      return e
    },
    endEnrolment: async (p: string, id: string) => {
      const e = enrolments.find((x) => x.id === id && x.programmeId === p && x.status === 'active')
      if (e) e.status = 'ended'
      return Boolean(e)
    },
    listDays: async () => dayRows,
    findDay: async (_p: string, n: number) => dayRows.find((d) => d.dayNumber === n) ?? null,
    listFiles: async () => [],
    // every day shares the same bank, so a student can take the quiz on any day they have opened
    addDayQuestion: async (_d: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }) => {
      const q = { id: `d1q${dayQs.length}`, dayId: 'day1', position: dayQs.length, answer: null as string | null, acceptedAnswers: [] as string[], ...data }
      dayQs.push(q)
      return q
    },
    deleteDayQuestion: async (_p: string, id: string) => {
      const i = dayQs.findIndex((q) => q.id === id)
      if (i >= 0) dayQs.splice(i, 1)
      return i >= 0
    },
    listDayQuestions: async () => dayQs,
    findDayQuestions: async (ids: string[]) => dayQs.filter((q) => ids.includes(q.id)).map((q) => ({ ...q, dayNumber: 1 })),
    setNotesEnd: async () => {},
    setQuestionsBanked: async () => {},
    daysToCollect: async () => [],
    teacherFiles: async () => [
      { id: 'f1', dayId: 'day1', appUserId: null, filename: 'n.pdf', contentType: 'application/pdf', bytes: 1, pageCount: 2, createdAt: new Date(0), storageKey: 'k', programmeId: 'p1', dayNumber: 1 },
      { id: 'f2', dayId: 'day1', appUserId: null, filename: 'n2.pdf', contentType: 'application/pdf', bytes: 1, pageCount: 3, createdAt: new Date(1), storageKey: 'k2', programmeId: 'p1', dayNumber: 1 },
    ],
    deleteFile: async () => true,
    getFactsAcknowledgedAt: async (_e: string, n: number) => factsAck.get(n) ?? null,
    acknowledgeFacts: async (_e: string, n: number, at: Date) => void (factsAck.has(n) || factsAck.set(n, at)),
    findFile: async (id: string) =>
      id === 'teacher-file'
        ? { id, dayId: 'day1', appUserId: null, filename: 'n.pdf', contentType: 'application/pdf', bytes: 1, pageCount: 2, createdAt: new Date(0), storageKey: 'k', programmeId: 'p1', dayNumber: 1 }
        : id === 'day2-file'
          ? { id, dayId: 'day2', appUserId: null, filename: 'n.pdf', contentType: 'application/pdf', bytes: 1, pageCount: 2, createdAt: new Date(0), storageKey: 'k2', programmeId: 'p1', dayNumber: 2 }
        : id === 'day9-file'
          ? { id, dayId: 'd9', appUserId: null, filename: 'n.pdf', contentType: 'application/pdf', bytes: 1, pageCount: 2, createdAt: new Date(0), storageKey: 'k9', programmeId: 'p1', dayNumber: 9 }
          : null,
    saveGeneratedContent: async (_d: string, data: unknown) => void generated.push(data),
    listBank: async () => [],
    listExams: async () => [{ id: 'e5', programmeId: 'p1', dayNumber: 5, questionCount: 2 }],
    findExam: async (id: string) => (id === 'e5' ? { id: 'e5', programmeId: 'p1', dayNumber: 5 } : null),
    listQuestions: async () => examQs,
    listReadDays: async () => [...reads],
    markRead: async (_e: string, n: number) => void reads.add(n),
    listDayChecks: async () => checks,
    findDayCheck: async (_e: string, n: number) => checks.find((c) => c.dayNumber === n) ?? null,
    saveDayCheck: async (row: Omit<DayCheckRow, 'updatedAt'>) => {
      const i = checks.findIndex((c) => c.dayNumber === row.dayNumber)
      const full = { ...row, updatedAt: new Date(0) }
      if (i >= 0) checks[i] = full
      else checks.push(full)
    },
    listPassesForProgramme: async () => [
      ...checks.filter((c) => c.passed).map((c) => ({ appUserId: 'u1', name: 'Anu Menon', dayNumber: c.dayNumber, passedOn: c.passedOn, score: c.score, total: c.total, studySeconds: c.studySeconds })),
      ...others.map((o) => ({ total: 5, ...o })),
    ],
    recordDayStart: async (_e: string, n: number) => void (active.has(n) || active.set(n, { seconds: 0, lastTick: null })),
    getActiveSeconds: async (_e: string, n: number) => active.get(n)?.seconds ?? 0,
    addActiveSeconds: async (_e: string, n: number, requested: number, now: Date) => {
      const row = active.get(n) ?? { seconds: 0, lastTick: null }
      row.seconds += tickIncrement(requested, row.lastTick ? now.getTime() - row.lastTick.getTime() : null)
      row.lastTick = now
      active.set(n, row)
      return row.seconds
    },
    listUploadsForProgramme: async () => uploads,
    listFastest: async (_p: string, n: number) =>
      [
        ...checks.filter((c) => c.dayNumber === n && c.passed && c.studySeconds !== null).map((c) => ({ appUserId: 'u1', name: 'Anu Menon', seconds: c.studySeconds as number })),
        ...others.filter((o) => o.dayNumber === n && o.studySeconds !== null).map((o) => ({ appUserId: o.appUserId, name: o.name, seconds: o.studySeconds as number })),
      ].sort((a, b) => a.seconds - b.seconds),
    listEnrolments: async () => enrolments.map((e) => ({ ...e, person: { id: e.appUserId, email: 'a@b.com', name: 'Anu Menon' }, daysRead: reads.size, examsTaken: attempts.length })),
    listAttempts: async () => attempts.map((a) => ({ ...a, dayNumber: 5 })),
    findAttempt: async (examId: string, enrolmentId: string) => attempts.find((a) => a.examId === examId && a.enrolmentId === enrolmentId) ?? null,
    saveAttempt: async (d: Omit<(typeof attempts)[number], 'id' | 'createdAt'>) => {
      const a = { ...d, id: 'a1', createdAt: new Date(0) }
      attempts.push(a)
      return a
    },
  }
  return { repo: repo as unknown as ProgrammeRepository, generated, active, uploads, others, checks }
}

async function enrolled(options: Options = {}) {
  const f = fakeRepo(options)
  await enrolStudent(f.repo, 'p1', { email: 'a@b.com', joinedOn: '2026-11-23' }, '2026-11-23') // Day 1 = 24 Nov
  return f
}

/** Takes the quick check: the first `right` blanks filled correctly ('yes'), the rest wrongly. */
async function takeQuiz(repo: ProgrammeRepository, right: number, today = '2026-11-24', day = 1) {
  const quiz = await getDayQuiz(repo, 'u1', day, today)
  const answers = Object.fromEntries(quiz.questions.map((q, i) => [q.id, i < right ? 'Yes' : 'no']))
  return submitDayCheck(repo, 'u1', day, answers, today)
}

/** Read a paper, then press Save on what was read. */
async function importPaper(repo: Parameters<typeof readExamPaper>[0], programmeId: string, examId: string, key: string, read: Parameters<typeof readExamPaper>[4]) {
  const { questions, skipped } = await readExamPaper(repo, programmeId, examId, key, read)
  return { ...(await saveExamPaper(repo, programmeId, examId, key, questions)), skipped }
}

describe('enrolment and days', () => {
  it('starts Day 1 the day after joining, and refuses a second programme', async () => {
    const { repo } = fakeRepo()
    const e = await enrolStudent(repo, 'p1', { email: 'A@B.com', joinedOn: '2026-11-23' }, '2026-11-23')
    expect(e.startsOn).toBe('2026-11-24')
    await expect(enrolStudent(repo, 'p1', { email: 'a@b.com' }, '2026-11-23')).rejects.toThrow(/already/)
    await expect(enrolStudent(fakeRepo().repo, 'p1', { email: 'nobody@x.com' }, '2026-11-23')).rejects.toThrow(/not found/)
  })

  it('takes a removed student back on the same programme, with the new start date', async () => {
    const { repo } = fakeRepo()
    const first = await enrolStudent(repo, 'p1', { email: 'a@b.com', joinedOn: '2026-11-23' }, '2026-11-23')
    await removeStudent(repo, 'p1', first.id)
    const again = await enrolStudent(repo, 'p1', { email: 'a@b.com', joinedOn: '2026-12-04' }, '2026-12-04')
    expect(again).toMatchObject({ id: first.id, status: 'active', startsOn: '2026-12-05' })
  })

  it('locks days that have not opened, and expires access 14 days after day 90', async () => {
    const { repo } = await enrolled()
    await expect(getDayView(repo, 'u1', 1, '2026-11-23')).rejects.toThrow(/opens on 2026-11-24/)
    expect((await getDayView(repo, 'u1', 1, '2026-11-24')).dayNumber).toBe(1)
    await expect(getDayView(repo, 'u1', 1, '2027-03-15')).rejects.toThrow(/access to the notes has ended/)
  })

  it('does not send questions with the page: only how many the quiz will ask', async () => {
    const { repo } = await enrolled({ bank: 26 })
    const v = await getDayView(repo, 'u1', 1, '2026-11-24')
    expect(v.quizSize).toBe(20)
    expect(JSON.stringify(v)).not.toContain('DQ')
  })
})

describe('opening the next day', () => {
  it('opens each day on its date, even when the day before was never saved', async () => {
    const { repo } = await enrolled({ days: 3 })
    // 25 Nov: day 2's date has come; day 1 was missed but that does not hold day 2 back
    expect((await getDayView(repo, 'u1', 2, '2026-11-25')).unlockedThrough).toBe(2)
    expect((await getDayView(repo, 'u1', 1, '2026-11-25')).dayNumber).toBe(1) // the missed day stays open
    // no peeking ahead: day 3's date is still a day away
    await expect(getDayView(repo, 'u1', 3, '2026-11-25')).rejects.toThrow(/Day 3 opens on 2026-11-26/)
  })

  it('shuts every action on a day whose date has not come: reading, the clock, the quiz, saving and uploads', async () => {
    const { repo } = await enrolled({ days: 3 })
    const closed = /Day 3 opens on 2026-11-26/
    await expect(tickDay(repo, 'u1', 3, 10, '2026-11-25')).rejects.toThrow(closed)
    await expect(getDayQuiz(repo, 'u1', 3, '2026-11-25')).rejects.toThrow(closed)
    await expect(submitDayCheck(repo, 'u1', 3, { x: 0 }, '2026-11-25')).rejects.toThrow(closed)
    await expect(markDayRead(repo, 'u1', 3, '2026-11-25')).rejects.toThrow(closed)
    await expect(prepareUpload(repo, { kind: 'student', appUserId: 'u1' }, { dayNumber: 3 }, '2026-11-25')).rejects.toThrow(closed)
  })

  it("shows a student who missed days today's chapter, with the missed ones open to catch up", async () => {
    const { repo } = await enrolled({ days: 3 })
    const j = await getJourney(repo, 'u1', '2026-11-27') // day 4 by the calendar, nothing saved
    expect(j?.currentDay).toBe(4)
    expect(j?.days.slice(0, 5).map((d) => d.state)).toEqual(['behind', 'behind', 'behind', 'today', 'locked'])
    expect(j?.today?.dayNumber).toBe(4)
    expect((await getMissedDays(repo, 'u1', '2026-11-27'))?.missed.map((d) => d.dayNumber)).toEqual([1, 2, 3])
    await takeQuiz(repo, 5, '2026-11-27', 1) // catching up on day 1 clears it from the missed list
    expect((await getMissedDays(repo, 'u1', '2026-11-27'))?.missed.map((d) => d.dayNumber)).toEqual([2, 3])
  })

  it("lets a director open any day: they are not on the programme", async () => {
    const { repo } = fakeRepo({ days: 3 })
    expect((await getDirectorDayView(repo, 'p1', 3, '2026-11-24')).unlockedThrough).toBe(90)
  })
})

describe('the reading clock', () => {
  it('adds heartbeat seconds, never more than 20 at once or more than really elapsed', async () => {
    const { repo } = await enrolled()
    const t0 = new Date('2026-11-24T05:00:00Z')
    expect(await tickDay(repo, 'u1', 1, 10, '2026-11-24', t0)).toBe(10)
    expect(await tickDay(repo, 'u1', 1, 10, '2026-11-24', new Date(t0.getTime() + 10_000))).toBe(20)
    expect(await tickDay(repo, 'u1', 1, 500, '2026-11-24', new Date(t0.getTime() + 60_000))).toBe(40) // capped at 20
    expect(await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date(t0.getTime() + 62_000))).toBe(42) // only 2 s really elapsed
  })

  it('resumes where it stopped when the student comes back', async () => {
    const { repo } = await enrolled()
    await tickDay(repo, 'u1', 1, 15, '2026-11-24', new Date('2026-11-24T05:00:00Z'))
    expect((await getDayView(repo, 'u1', 1, '2026-11-24')).activeSeconds).toBe(15)
  })

  it('refuses ticks for days that have not opened, and stops counting once the day is saved', async () => {
    const { repo } = await enrolled()
    await expect(tickDay(repo, 'u1', 2, 10, '2026-11-24')).rejects.toThrow(/Day 2 opens on/)
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:00Z'))
    await takeQuiz(repo, 5)
    expect(await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:05:00Z'))).toBe(30) // the saved time, unchanged
  })
})

describe('typing quick-check questions by hand', () => {
  it('adds an MCQ, and from then on the quiz asks only the MCQs, never the old blanks', async () => {
    const { repo } = await enrolled({ bank: 5 }) // five old fill-in-the-blank questions
    expect((await getDayQuiz(repo, 'u1', 1, '2026-11-24')).questions.every((q) => q.kind === 'blank')).toBe(true)
    const options = ['Sree Narayana Guru', 'Ayyankali', 'Chattampi Swamikal', 'Dr. Palpu']
    await addDayQuestion(repo, 'p1', 1, { text: 'Who founded the SNDP Yogam?', options, correctIndex: 0, explanation: 'In 1903.' })
    await addDayQuestion(repo, 'p1', 1, { text: 'Who led the Villuvandi Samaram?', options, correctIndex: 1, explanation: null })
    expect((await getDayView(repo, 'u1', 1, '2026-11-24')).quizSize).toBe(2)
    const quiz = await getDayQuiz(repo, 'u1', 1, '2026-11-24')
    expect(quiz.questions.map((q) => q.kind)).toEqual(['choice', 'choice'])
    expect(quiz.questions[0].options).toHaveLength(4)
    expect(JSON.stringify(quiz)).not.toContain('correctIndex')
    const answers = Object.fromEntries(quiz.questions.map((q) => [q.id, q.text.includes('SNDP') ? 0 : 1]))
    // the old blanks are never asked, so answers to them are refused
    await expect(submitDayCheck(repo, 'u1', 1, { d1q0: 'yes', d1q1: 'yes' }, '2026-11-24')).rejects.toThrow(/not the questions/)
    expect(await submitDayCheck(repo, 'u1', 1, answers, '2026-11-24')).toMatchObject({ correct: 2, total: 2 })
  })

  it('refuses a bad question with a message the director can fix', async () => {
    const { repo } = fakeRepo()
    const options = ['a', 'b', 'c', 'd']
    await expect(addDayQuestion(repo, 'p1', 1, { text: '', options, correctIndex: 0 })).rejects.toThrow(/question is required/)
    await expect(addDayQuestion(repo, 'p1', 1, { text: 'Q?', options: ['a', 'b', 'c'], correctIndex: 0 })).rejects.toThrow(/all 4 options/)
    await expect(addDayQuestion(repo, 'p1', 1, { text: 'Q?', options: ['a', 'b', 'c', 'A'], correctIndex: 0 })).rejects.toThrow(/the same/)
    await expect(addDayQuestion(repo, 'p1', 1, { text: 'Q?', options, correctIndex: null })).rejects.toThrow(/right option/)
    await expect(addDayQuestion(repo, 'nope', 1, { text: 'Q?', options, correctIndex: 0 })).rejects.toThrow(/not found/)
  })

  it('removes a question, and says so when it is not there', async () => {
    const { repo } = fakeRepo({ bank: 3 })
    await expect(deleteDayQuestion(repo, 'p1', 'd1q0')).resolves.toBeUndefined()
    await expect(deleteDayQuestion(repo, 'p1', 'd1q0')).rejects.toThrow(/not found/)
  })
})

describe('the pop-up quiz', () => {
  it('draws twenty random questions from a bigger bank, without answers, and a fresh draw each time', async () => {
    const { repo } = await enrolled({ bank: 26 })
    const a = await getDayQuiz(repo, 'u1', 1, '2026-11-24', () => 0.1)
    const b = await getDayQuiz(repo, 'u1', 1, '2026-11-24', () => 0.9)
    expect(a.questions).toHaveLength(20)
    expect(new Set(a.questions.map((q) => q.id)).size).toBe(20)
    expect(JSON.stringify(a)).not.toContain('correctIndex')
    expect(a.questions.map((q) => q.id)).not.toEqual(b.questions.map((q) => q.id))
  })

  it('asks every question when the bank is small, and rejects a day with none', async () => {
    const small = await enrolled({ bank: 3 })
    expect((await getDayQuiz(small.repo, 'u1', 1, '2026-11-24')).questions).toHaveLength(3)
    const none = await enrolled({ bank: 0 })
    await expect(getDayQuiz(none.repo, 'u1', 1, '2026-11-24')).rejects.toThrow(/no quick check/)
  })

  it('one attempt: a low score still saves the day and starts the streak', async () => {
    const { repo } = await enrolled()
    const r = await takeQuiz(repo, 2)
    expect(r).toMatchObject({ correct: 2, total: 5, streak: 1 })
    const j = await getJourney(repo, 'u1', '2026-11-24')
    expect(j?.days[0].state).toBe('read')
    expect(j?.doneToday).toBe(true)
    await expect(takeQuiz(repo, 5)).rejects.toThrow(/already saved/)
  })

  it('refuses answers that are not the questions that were asked', async () => {
    const { repo } = await enrolled({ bank: 12 })
    await expect(submitDayCheck(repo, 'u1', 1, { d1q0: 0, d1q1: 0, d1q2: 0 }, '2026-11-24')).rejects.toThrow(/not the questions/) // too few
    await expect(submitDayCheck(repo, 'u1', 1, { d1q0: 0, d1q1: 0, d1q2: 0, d1q3: 0, nope: 0 }, '2026-11-24')).rejects.toThrow(/not the questions/)
    await expect(submitDayCheck(repo, 'u1', 1, [0, 0, 0, 0, 0], '2026-11-24')).rejects.toThrow(/answers are required/)
  })

  it('a day with a quick check cannot be finished by just marking it read', async () => {
    const { repo } = await enrolled()
    await expect(markDayRead(repo, 'u1', 1, '2026-11-24')).rejects.toThrow(/quick check/)
  })

  it('brings misses back as revision and clears the ones answered right', async () => {
    const { repo } = await enrolled()
    const quiz = await getDayQuiz(repo, 'u1', 1, '2026-11-24', () => 0.5)
    const answers = Object.fromEntries(quiz.questions.map((q, i) => [q.id, i < 3 ? 'yes' : 'no'])) // misses the last two asked
    await submitDayCheck(repo, 'u1', 1, answers, '2026-11-24')
    const missed = quiz.questions.slice(3).map((q) => q.id).sort()
    const rev = await getRevision(repo, 'u1')
    expect(rev.map((q) => q.id).sort()).toEqual(missed)
    expect(await submitRevision(repo, 'u1', { [missed[0]]: ' YES ', [missed[1]]: 'nope' })).toEqual({ cleared: 1 })
    expect(await getRevision(repo, 'u1')).toHaveLength(1)
  })

  it('shows students a day only once staff have saved it: no notes, facts, quiz or finishing before', async () => {
    const { repo } = await enrolled({ days: 2, unsaved: [1] })
    const view = await getDayView(repo, 'u1', 1, '2026-11-24')
    expect(view.day).toBeNull()
    expect(view.teacherFiles).toEqual([])
    expect(view.quizSize).toBe(0)
    await expect(getDayQuiz(repo, 'u1', 1, '2026-11-24')).rejects.toThrow(/no quick check yet/)
    await expect(submitDayCheck(repo, 'u1', 1, {}, '2026-11-24')).rejects.toThrow(/no quick check yet/)
    await expect(markDayRead(repo, 'u1', 1, '2026-11-24')).rejects.toThrow(/still preparing/)
    await expect(authoriseFile(repo, 'teacher-file', { appUserId: 'u1', canManage: false }, '2026-11-24')).rejects.toThrow(/not found/)
    // Staff still see and reach it.
    await expect(authoriseFile(repo, 'teacher-file', { appUserId: null, canManage: true }, '2026-11-24')).resolves.toMatchObject({ id: 'teacher-file' })
    expect((await getDirectorDayView(repo, 'p1', 1, '2026-11-24')).day).not.toBeNull()
  })

  it('leaves an unsaved day untitled on the student board and the missed list', async () => {
    const { repo } = await enrolled({ days: 2, unsaved: [1] })
    const journey = await getJourney(repo, 'u1', '2026-11-25')
    expect(journey!.days[0]).toMatchObject({ dayNumber: 1, title: null, hasNotes: false })
    expect(journey!.days[1]).toMatchObject({ dayNumber: 2, title: 'Day 2', hasNotes: true })
    expect((await getMissedDays(repo, 'u1', '2026-11-25'))!.missed[0]).toEqual({ dayNumber: 1, title: null })
  })

  it('keeps the quick check shut until every key fact is ticked off', async () => {
    const { repo } = await enrolled()
    const day = { id: 'day1', programmeId: 'p1', dayNumber: 1, title: 'Rivers', titleMl: null, notes: null, keyFacts: ['Periyar is the longest'], aiGeneratedAt: null, savedAt: new Date(0) }
    ;(repo as unknown as { findDay: () => Promise<unknown> }).findDay = async () => day
    expect((await getDayView(repo, 'u1', 1, '2026-11-24')).factsAcknowledged).toBe(false)
    await expect(getDayQuiz(repo, 'u1', 1, '2026-11-24')).rejects.toThrow(/key facts first/)
    await acknowledgeFacts(repo, 'u1', 1, '2026-11-24')
    expect((await getDayView(repo, 'u1', 1, '2026-11-24')).factsAcknowledged).toBe(true)
    expect((await getDayQuiz(repo, 'u1', 1, '2026-11-24')).questions[0]).toMatchObject({ kind: 'blank', options: [] })
  })

  it('does not un-save a day that another tab saved while this send was being marked', async () => {
    const { repo, checks } = await enrolled()
    await takeQuiz(repo, 3)
    // As a slower send would see it: nothing saved at the guard, saved by the time the record is read.
    repo.listDayChecks = async () => []
    repo.listReadDays = async () => []
    await expect(takeQuiz(repo, 0)).rejects.toThrow(/already saved/)
    expect(checks[0]).toMatchObject({ score: 3, passed: true, attempts: 1 })
  })

  it('closes the quiz once the day is saved: no second go, the score stays', async () => {
    const { repo, checks } = await enrolled()
    await takeQuiz(repo, 3)
    await expect(takeQuiz(repo, 5)).rejects.toThrow(/already saved/)
    await expect(submitDayCheck(repo, 'u1', 1, {}, '2026-11-24')).rejects.toThrow(/already saved/)
    expect(checks[0]).toMatchObject({ score: 3, total: 5, passed: true, attempts: 1 })
  })
})

describe('speed against the batch', () => {
  it('times the first pass by ACTIVE reading seconds, never the wall clock', async () => {
    const { repo } = await enrolled()
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:00Z'))
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:20Z'))
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:40Z')) // 60 s of reading, then the student wandered off for hours
    const r = await takeQuiz(repo, 5)
    expect(r).toMatchObject({ studySeconds: 60, fastestRank: 1, speedBonus: 3, medal: 'gold', pointsEarned: 10 + 15 + 3 })
  })

  it('ranks you against the others: earlier finishers get the bigger bonus', async () => {
    const { repo, others } = await enrolled()
    others.push({ appUserId: 'u2', name: 'Rahul', dayNumber: 1, passedOn: '2026-11-24', score: 5, studySeconds: 40 })
    others.push({ appUserId: 'u3', name: 'Seena', dayNumber: 1, passedOn: '2026-11-24', score: 5, studySeconds: 70 })
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:00Z'))
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:20Z'))
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:40Z')) // 60 s: between Rahul (40) and Seena (70)
    const r = await takeQuiz(repo, 5)
    expect(r).toMatchObject({ fastestRank: 2, speedBonus: 2, medal: 'silver', pointsEarned: 10 + 15 + 2 })
  })

  it('keeps a pass with a wrong answer out of the speed race', async () => {
    const { repo } = await enrolled()
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:00Z'))
    const r = await takeQuiz(repo, 4)
    expect(r).toMatchObject({ fastestRank: null, speedBonus: 0, medal: null, pointsEarned: 10 + 12 - 1 })
  })

  it('gives no speed bonus when no reading time was counted', async () => {
    const { repo } = await enrolled()
    const r = await takeQuiz(repo, 5)
    expect(r).toMatchObject({ studySeconds: null, speedBonus: 0, fastestRank: null, medal: null, pointsEarned: 25 })
  })

  it('puts the batch-relative bonus into the programme league, so the quicker student ranks higher', async () => {
    const { repo, others } = await enrolled()
    others.push({ appUserId: 'u2', name: 'Rahul Nair', dayNumber: 1, passedOn: '2026-11-24', score: 5, studySeconds: 40 })
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:00Z'))
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:20Z'))
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:40Z')) // 60 s: slower than Rahul
    await takeQuiz(repo, 5)
    const j = await getJourney(repo, 'u1', '2026-11-24')
    // Rahul: 10 + 15 + 3 (gold) = 28. You: 10 + 15 + 2 (silver) = 27.
    expect(j?.ranking.top.map((r) => [r.name, r.points])).toEqual([['Rahul', 28], ['Anu', 27]])
    expect(j?.ranking.mine).toMatchObject({ rank: 2 })
    expect(j?.ranking.rival).toEqual({ name: 'Rahul', gap: 2 })
  })

  it('counts shared notes toward the programme points and the level, once per day', async () => {
    const { repo, uploads } = await enrolled()
    uploads.push({ appUserId: 'u1', dayNumber: 1, on: '2026-11-24' })
    const j = await getJourney(repo, 'u1', '2026-11-25')
    expect(j?.ranking.mine?.points).toBe(5)
    expect(j?.totalPoints).toBe(5)
  })

  it("shows the speed run for the day with your own time", async () => {
    const { repo } = await enrolled()
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:00Z'))
    await takeQuiz(repo, 5)
    const j = await getJourney(repo, 'u1', '2026-11-24')
    expect(j?.speedRun).toMatchObject({ dayNumber: 1, mineSeconds: 30 }) // 20 s counted, clamped up to the 30 s minimum
    expect(j?.speedRun?.top[0]).toMatchObject({ name: 'Anu', seconds: 30, mine: true })
  })
})

describe('AI-drafted day content', () => {
  const reader = (title: string | null): DayContentReader => ({
    read: vi.fn(async () => ({ title, titleMl: null, keyFacts: ['f1', 'f2'], questions: [{ text: 'Q?', options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: null }] })),
  })
  const load = async () => ({ bytes: new Uint8Array([1]), contentType: 'application/pdf', fileName: 'n.pdf' })

  it('replaces the Day N placeholder with the heading it read', async () => {
    const { repo, generated } = fakeRepo()
    const r = await generateDayContent(repo, reader('Kerala Renaissance'), load, 'p1', 1, 'u9')
    expect(r).toEqual({ title: 'Kerala Renaissance', keyFacts: 2, questions: 1, files: 2, source: 'ai' })
    expect(generated[0]).toMatchObject({ title: { title: 'Kerala Renaissance' }, keyFacts: ['f1', 'f2'] })
  })

  it('never overwrites a title the director typed', async () => {
    const { repo, generated } = fakeRepo()
    ;(repo as unknown as { findDay: () => Promise<unknown> }).findDay = async () => ({ id: 'day1', title: 'My own title', titleMl: null, notes: null, keyFacts: [], aiGeneratedAt: null })
    const r = await generateDayContent(repo, reader('Something else'), load, 'p1', 1, null)
    expect(r.title).toBe('My own title')
    expect((generated[0] as { title: unknown }).title).toBeNull()
  })

  it('a title-only draft (offline reader) renames the day but never touches facts or the quick check', async () => {
    const { repo, generated } = fakeRepo()
    const upserts: unknown[] = []
    ;(repo as unknown as { upsertDay: (p: string, d: unknown) => Promise<unknown> }).upsertDay = async (_p, d) => void upserts.push(d)
    const offline: DayContentReader = { read: async () => ({ title: 'Water metro', titleMl: null, keyFacts: [], questions: [], source: 'offline' }) }
    const r = await generateDayContent(repo, offline, load, 'p1', 1, null)
    expect(r).toMatchObject({ title: 'Water metro', keyFacts: 0, questions: 0, source: 'offline' })
    expect(generated).toHaveLength(0)
    expect(upserts[0]).toMatchObject({ dayNumber: 1, title: 'Water metro' })
  })

  it('fails clearly when nothing could be read', async () => {
    const { repo } = fakeRepo()
    const empty: DayContentReader = { read: async () => ({ title: null, titleMl: null, keyFacts: [], questions: [] }) }
    await expect(generateDayContent(repo, empty, load, 'p1', 1, null)).rejects.toThrow(/nothing could be read/)
  })
})

describe('viewing notes', () => {
  it('lets a student view teacher files on days that opened, never future days', async () => {
    const { repo } = await enrolled()
    expect((await authoriseFile(repo, 'teacher-file', { appUserId: 'u1', canManage: false }, '2026-11-24')).id).toBe('teacher-file')
    await expect(authoriseFile(repo, 'day9-file', { appUserId: 'u1', canManage: false }, '2026-11-24')).rejects.toThrow(/not found/)
    await expect(authoriseFile(repo, 'teacher-file', { appUserId: 'stranger', canManage: false }, '2026-11-24')).rejects.toThrow(/not found/)
    expect((await authoriseFile(repo, 'day9-file', { appUserId: null, canManage: true }, '2026-11-24')).id).toBe('day9-file')
  })
})

describe('exams', () => {
  it('opens on day 5, takes one attempt, and only then shows the result', async () => {
    const { repo } = await enrolled()
    await expect(getExamForTaking(repo, 'u1', 'e5', '2026-11-27')).rejects.toThrow(/opens on day 5/)
    const exam = await getExamForTaking(repo, 'u1', 'e5', '2026-11-28')
    expect(JSON.stringify(exam)).not.toContain('correctIndex')
    await expect(getExamResult(repo, 'u1', 'e5', '2026-11-28')).rejects.toThrow(/take the exam first/)
    const result = await submitExam(repo, 'u1', 'e5', [0, 0], '2026-11-28')
    expect(result).toMatchObject({ correct: 1, wrong: 1, unanswered: 0, programmeId: 'p1' })
    await expect(submitExam(repo, 'u1', 'e5', [0, 1], '2026-11-28')).rejects.toThrow(/already taken/)
    expect((await getExamResult(repo, 'u1', 'e5', '2026-11-30')).correct).toBe(1)
  })

  it('closes the window after 3 days', async () => {
    const { repo } = await enrolled()
    await expect(submitExam(repo, 'u1', 'e5', [0, 1], '2026-12-01')).rejects.toThrow(/closed/)
  })
})

describe("the director's view of the same board", () => {
  it('shows the programme with no personal progress, every day open to edit, and links to the editors', async () => {
    const { repo } = await enrolled()
    await takeQuiz(repo, 5)
    const j = await getDirectorJourney(repo, 'p1', 'director-id', '2026-11-25')
    expect(j).toMatchObject({ director: true, readCount: 0, streak: 0, revisionCount: 0, doneToday: false })
    expect(j?.links).toEqual({ dayBase: '/smart-topics/p1/day', examBase: '/smart-topics/p1/exam' })
    expect(j?.days).toHaveLength(90)
    expect(j?.days.every((d) => d.state !== 'locked')).toBe(true)
    expect(j?.exams.every((e) => e.attempt === null)).toBe(true)
    expect(j?.ranking.top[0]).toMatchObject({ name: 'Anu', rank: 1 })
    expect(await getDirectorJourney(repo, 'nope', 'd', '2026-11-25')).toBeNull()
  })

  it('gives a student the study links', async () => {
    const { repo } = await enrolled()
    const j = await getJourney(repo, 'u1', '2026-11-24')
    expect(j).toMatchObject({ director: false })
    expect(j?.links).toEqual({ dayBase: '/smart-topics/day', examBase: '/smart-topics/exam' })
  })
})

describe("the director's view of a day", () => {
  it('is the same study screen, open on any day, with the whole question bank and its answers for review', async () => {
    const { repo } = fakeRepo({ bank: 26 }) // no enrolment: a director is not on the programme
    const v = await getDirectorDayView(repo, 'p1', 1, '2026-11-24')
    expect(v).toMatchObject({ programmeId: 'p1', dayNumber: 1, isRead: false, check: null, quizSize: 20, activeSeconds: 0 })
    expect(v.review).toHaveLength(26)
    expect(v.review?.[0]).toMatchObject({ answer: 'yes', options: [] })
  })

  it('shows an empty day instead of failing, and refuses a missing programme or a bad day', async () => {
    const { repo } = fakeRepo()
    expect((await getDirectorDayView(repo, 'p1', 9, '2026-11-24')).day).toBeNull()
    await expect(getDirectorDayView(repo, 'nope', 1, '2026-11-24')).rejects.toThrow(/not found/)
    await expect(getDirectorDayView(repo, 'p1', 91, '2026-11-24')).rejects.toThrow(/not found/)
  })
})

describe('the per-day record', () => {
  it('logs each day the student has reached, newest first, with score, time and saved notes', async () => {
    const { repo, uploads } = await enrolled()
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:00Z'))
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:20Z'))
    await takeQuiz(repo, 4)
    uploads.push({ appUserId: 'u1', dayNumber: 1, on: '2026-11-24' })
    const j = await getJourney(repo, 'u1', '2026-11-25')
    expect(j?.dayLog.map((d) => d.dayNumber)).toEqual([2, 1])
    expect(j?.dayLog[0]).toMatchObject({ dayNumber: 2, done: false, score: null, notesSaved: false })
    expect(j?.dayLog[1]).toMatchObject({ dayNumber: 1, done: true, score: 4, total: 5, studySeconds: 40, notesSaved: true })
  })

  it("gives the director every student's days to track", async () => {
    const { repo, uploads } = await enrolled()
    await tickDay(repo, 'u1', 1, 20, '2026-11-24', new Date('2026-11-24T05:00:00Z'))
    await takeQuiz(repo, 5)
    uploads.push({ appUserId: 'u1', dayNumber: 1, on: '2026-11-24' })
    const tracks = await listStudentTracks(repo, 'p1', '2026-11-26')
    expect(tracks).toHaveLength(1)
    expect(tracks[0]).toMatchObject({ name: 'Anu Menon', currentDay: 3, notesDays: [1] })
    expect(tracks[0].done).toEqual([{ dayNumber: 1, score: 5, studySeconds: 30 }])
  })
})

describe('the journey', () => {
  it('builds 90 days, hides future titles, and shows the batch ranking by first name', async () => {
    const { repo } = await enrolled()
    await takeQuiz(repo, 5)
    const j = await getJourney(repo, 'u1', '2026-11-26') // day 3
    expect(j?.currentDay).toBe(3)
    expect(j?.days).toHaveLength(90)
    expect(j?.days[3].title).toBeNull()
    expect(j?.next?.slot.dayNumber).toBe(5)
    expect(j?.ranking.top[0]).toMatchObject({ name: 'Anu', rank: 1 })
    expect(j?.weekDone).toBe(1)
    expect(await getJourney(repo, 'u1', '2026-11-26', 'other-programme')).toBeNull()
  })
})

describe('a question paper for a Smart Topics exam', () => {
  it('adds the questions read from the paper, only for an upload in this exam folder', async () => {
    const { repo } = fakeRepo()
    const added: unknown[] = []
    let sat = 0
    const r = { ...repo, countExamAttempts: async () => sat, addQuestion: async (_e: string, q: unknown) => (added.push(q), q) } as unknown as ProgrammeRepository
    const read = async () => ({ questions: [{ text: 'Q', options: ['a', 'b', 'c', 'd'], correctIndex: 2, explanation: null }], skipped: 1 })
    await expect(importPaper(r, 'p1', 'e5', 'elsewhere/x.pdf', read)).rejects.toThrow(/does not belong/)
    await expect(importPaper(r, 'p2', 'e5', `${examPaperFolder('p2', 'e5')}/x.pdf`, read)).rejects.toThrow(/not found/)
    const out = await importPaper(r, 'p1', 'e5', `${examPaperFolder('p1', 'e5')}/x.pdf`, read)
    expect(out).toMatchObject({ added: 1, skipped: 1 })
    expect(added).toHaveLength(1)
    // once anyone has sat it, its questions are locked (results pair answers with questions by position)
    sat = 1
    await expect(importPaper(r, 'p1', 'e5', `${examPaperFolder('p1', 'e5')}/y.pdf`, read)).rejects.toThrow(/locked/)
  })
})

describe('removeTeacherFile', () => {
  it('keeps the day as it is while other notes files remain', async () => {
    const { repo } = fakeRepo()
    const cleared: number[] = []
    const r = { ...repo, clearDayContent: async (_d: string, n: number) => void cleared.push(n) } as unknown as ProgrammeRepository
    const removed: string[] = []
    expect(await removeTeacherFile(r, 'p1', 'teacher-file', async (k) => void removed.push(k))).toEqual({ filesLeft: 2, dayCleared: false })
    expect(removed).toEqual(['k'])
    expect(cleared).toEqual([])
  })
  it('empties the day (topic, facts, questions) when its last notes file is removed', async () => {
    const { repo } = fakeRepo()
    const cleared: [string, number][] = []
    const r = { ...repo, teacherFiles: async () => [], clearDayContent: async (d: string, n: number) => void cleared.push([d, n]) } as unknown as ProgrammeRepository
    expect(await removeTeacherFile(r, 'p1', 'teacher-file', async () => {})).toEqual({ filesLeft: 0, dayCleared: true })
    expect(cleared).toEqual([['day1', 1]])
  })
  it('still empties the day if the stored copy could not be deleted', async () => {
    const { repo } = fakeRepo()
    const cleared: number[] = []
    const r = { ...repo, teacherFiles: async () => [], clearDayContent: async (_d: string, n: number) => void cleared.push(n) } as unknown as ProgrammeRepository
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await removeTeacherFile(r, 'p1', 'teacher-file', async () => { throw new Error('storage down') })
    expect(cleared).toEqual([1])
  })
})

describe('saving a day', () => {
  it('an AI read is a draft; only a staff save marks the day saved', async () => {
    const { repo, generated } = fakeRepo()
    const reader: DayContentReader = { read: async () => ({ title: 'Nobel Prize', titleMl: null, keyFacts: ['f1'], questions: [{ text: 'Who started it?', options: ['Alfred Nobel', 'Ada', 'Bo', 'Cy'], correctIndex: 0, explanation: null }] }) }
    await generateDayContent(repo, reader, async () => ({ bytes: new Uint8Array([1]), contentType: 'application/pdf', fileName: 'n.pdf' }), 'p1', 1, null)
    expect((generated[0] as { saved?: boolean }).saved).toBeFalsy()
    await saveDayContent(repo, 'p1', 1, { title: 'Nobel Prize', keyFacts: ['f1'], questions: [{ text: 'Who started it?', options: ['Alfred Nobel', 'Ada', 'Bo', 'Cy'], correctIndex: 0 }] })
    expect(generated[1]).toMatchObject({ saved: true, keyFacts: ['f1'] })
  })
})

describe('one go at the quick check', () => {
  it('saves the day whatever the score, shows the answers, and they come back when the day is opened again', async () => {
    const { repo } = await enrolled()
    const r = await takeQuiz(repo, 1) // 1 of 5
    expect(r).toMatchObject({ correct: 1, total: 5 })
    expect(r.review.every((q) => q.answer === 'yes')).toBe(true)
    const view = await getDayView(repo, 'u1', 1, '2026-11-24')
    expect(view.check).toMatchObject({ score: 1, passed: true })
    expect(view.savedReview).toHaveLength(5)
    expect(view.savedReview!.filter((q) => q.right)).toHaveLength(1)
    expect(view.savedReview![0]).toMatchObject({ kind: 'blank', given: 'Yes', answer: 'yes', right: true })
    expect(view.savedReview![4]).toMatchObject({ given: 'no', right: false })
    await expect(getDayQuiz(repo, 'u1', 1, '2026-11-24')).rejects.toThrow(/already saved/)
  })

  it('a refused second go leaves the saved answers as they were', async () => {
    const { repo } = await enrolled()
    await takeQuiz(repo, 4)
    const first = (await getDayView(repo, 'u1', 1, '2026-11-24')).savedReview
    await expect(takeQuiz(repo, 5)).rejects.toThrow(/already saved/)
    expect((await getDayView(repo, 'u1', 1, '2026-11-24')).savedReview).toEqual(first)
  })
})

describe('the class sheet: standing and saved days', () => {
  it('shares a tied rank, gives no rank without points, and lists only saved days, newest first', async () => {
    const { repo } = fakeRepo()
    const check = (dayNumber: number, passed: boolean) => ({ enrolmentId: 'x', dayNumber, score: 4, total: 5, passed, passedOn: passed ? '2026-12-01' : null, studySeconds: 300, answers: null, updatedAt: new Date(0) })
    const days = [1, 2, 3, 4, 5, 6, 7, 8]
    const checksOf: Record<string, ReturnType<typeof check>[]> = { e1: [...days.map((d) => check(d, true)), check(9, false)], e2: [], e3: [] }
    const sheet = {
      ...repo,
      listEnrolments: async () => ['u1', 'u2', 'u3'].map((id, i) => ({ id: `e${i + 1}`, programmeId: 'p1', appUserId: id, startsOn: '2026-11-24', status: 'active', person: { id, email: `${id}@x.com`, name: id }, daysRead: 0, examsTaken: 0 })),
      listDayChecks: async (id: string) => checksOf[id],
      listPassesForProgramme: async () => ['u1', 'u2'].map((appUserId) => ({ appUserId, name: appUserId, dayNumber: 1, passedOn: '2026-12-01', score: 4, total: 5, studySeconds: 300 })),
    } as unknown as ProgrammeRepository

    const [a, b, c] = await listStudentAnalyses(sheet, 'p1', '2026-12-04')
    expect(a.standing!.points).toBeGreaterThan(0)
    expect([a.standing!.rank, b.standing!.rank, c.standing!.rank]).toEqual([1, 1, null])
    expect(a.standing!.of).toBe(3)
    expect(a.log!.map((d) => d.dayNumber)).toEqual([8, 7, 6, 5, 4, 3, 2, 1])
    expect(c.log).toEqual([])
  })
})
