import { describe, expect, it } from 'vitest'
import type { BankQuestionRow, ProgrammeRepository, SplitWrite } from './ports'
import { tickIncrement } from '../domain/gamification'
import { topicNeed } from '../domain/question-split'
import { examSlots } from '../domain/schedule'
import { bankFolder, clearSpareBank, generateDayContent, getBankOverview, getExamForTaking, fillExamFromBank, importBankQuestions, splitQuestionBank, tickExam } from './use-cases'

const q = (text: string) => ({ text, options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: null })

/** Programme p1 with all 18 exams, an optional bank, and student u1 who started on 2026-01-01. */
function fakeRepo(opts: { bankPerTopic?: number; topics?: number[]; sat?: number[] } = {}) {
  const bank: BankQuestionRow[] = []
  for (const t of opts.topics ?? []) for (let i = 0; i < (opts.bankPerTopic ?? 0); i++) bank.push({ id: `b${t}-${i}`, programmeId: 'p1', dayNumber: t, text: `T${t} Q${i}`, options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: null, use: null, createdAt: new Date(0) })
  const exams = examSlots().map((s) => ({ id: `e${s.dayNumber}`, programmeId: 'p1', dayNumber: s.dayNumber, createdAt: new Date(0), questionCount: 0 }))
  const days: { id: string; programmeId: string; dayNumber: number; title: string; titleMl: string | null; notes: string | null; keyFacts: string[]; aiGeneratedAt: Date | null; savedAt: Date | null }[] = []
  const writes: SplitWrite[] = []
  const quiz: { dayNumber: number; checked: boolean; answer: string | null; text: string; options: string[]; correctIndex: number; explanation: string | null }[] = []
  const generated: { questions: unknown }[] = []
  const clock = { seconds: 0, lastTick: null as Date | null }
  const repo = {
    findProgramme: async (id: string) => (id === 'p1' ? { id: 'p1', title: 'LDC', targetExam: null, description: null, published: true, createdAt: new Date(0) } : null),
    listBank: async () => bank,
    listQuizQuestions: async () => quiz,
    addBankQuestions: async (_p: string, n: number, qs: { text: string; options: string[]; correctIndex: number; explanation: string | null }[], o?: { approved?: boolean }) => {
      for (const x of qs) bank.push({ id: `new${bank.length}`, programmeId: 'p1', dayNumber: n, use: null, createdAt: new Date(0), ...(o ? { pendingReview: !o.approved } : {}), ...x })
      return qs.length
    },
    removeSpareBank: async (_p: string, n: number) => {
      const before = bank.length
      for (let i = bank.length - 1; i >= 0; i--) if (bank[i].dayNumber === n && bank[i].use === null) bank.splice(i, 1)
      return before - bank.length
    },
    applySplit: async (w: SplitWrite) => {
      writes.push(w)
      for (const a of w.assign) bank.find((b) => b.id === a.id)!.use = a.use
    },
    listExams: async () => exams,
    countExamAttempts: async (id: string) => ((opts.sat ?? []).some((d) => `e${d}` === id) ? 1 : 0),
    listDays: async () => days,
    findDay: async (_p: string, n: number) => days.find((d) => d.dayNumber === n) ?? null,
    upsertDay: async (_p: string, d: { dayNumber: number; title: string; titleMl: string | null; notes: string | null }) => {
      const row = { id: `day${d.dayNumber}`, programmeId: 'p1', keyFacts: [], aiGeneratedAt: null, savedAt: null, ...d }
      days.push(row)
      return row
    },
    teacherFiles: async () => [{ id: 'f1', dayId: 'day1', appUserId: null, filename: 'n.pdf', contentType: 'application/pdf', bytes: 1, pageCount: 1, createdAt: new Date(0), storageKey: 'k', programmeId: 'p1', dayNumber: 1 }],
    saveGeneratedContent: async (_d: string, data: { questions: unknown }) => void generated.push(data),
    findActiveEnrolment: async (id: string) => (id === 'u1' ? { id: 'en1', programmeId: 'p1', appUserId: 'u1', startsOn: '2026-01-01', status: 'active', createdAt: new Date(0) } : null),
    findExam: async (id: string) => exams.find((e) => e.id === id) ?? null,
    findAttempt: async () => null,
    listQuestions: async () => [{ id: 'x1', examId: 'e25', position: 1, text: 'Q', options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: null, createdAt: new Date(0) }],
    getExamSeconds: async () => clock.seconds,
    addExamSeconds: async (_e: string, _en: string, requested: number, now: Date) => {
      clock.seconds += tickIncrement(requested, clock.lastTick ? now.getTime() - clock.lastTick.getTime() : null)
      clock.lastTick = now
      return clock.seconds
    },
  }
  return { repo: repo as unknown as ProgrammeRepository, bank, quiz, writes, days, generated }
}

describe('splitQuestionBank', () => {
  it('brings in AI quiz questions only for what a topic is missing, unchecked ones waiting for approval', async () => {
    const { repo, bank, quiz } = fakeRepo({ topics: [1], bankPerTopic: topicNeed(1) - 2 })
    for (let i = 0; i < 5; i++) quiz.push({ dayNumber: 1, checked: false, answer: null, ...q(i === 0 ? 'T1 Q0' : `quiz ${i}`) })
    expect((await getBankOverview(repo, 'p1')).fillable).toBe(2)
    expect(await splitQuestionBank(repo, 'p1')).toMatchObject({ aiUsed: 0, aiWaiting: 2 })
    expect(bank.filter((b) => b.pendingReview).map((b) => b.text)).toEqual(['quiz 3', 'quiz 4'])
    expect((await splitQuestionBank(repo, 'p1')).aiWaiting).toBe(0)
  })

  it('places each question once across the exams: 100 per mega, 25 per 5-day exam, none in a quick check', async () => {
    const all = Array.from({ length: 90 }, (_, i) => i + 1)
    const { repo, writes, bank } = fakeRepo({ topics: all, bankPerTopic: 30 })
    const out = await splitQuestionBank(repo, 'p1', () => 0.3)
    expect(out.short).toEqual([])
    expect(out.exams).toBe(18)
    const w = writes[0]
    const size = (id: string) => w.exams.find((e) => e.examId === id)!.questions.length
    expect([size('e25'), size('e50'), size('e75'), size('e90')]).toEqual([100, 100, 100, 100])
    expect(size('e5')).toBe(25)
    // no question text appears in two places
    const texts = w.exams.flatMap((e) => e.questions).map((x) => x.text)
    expect(texts).toHaveLength(750)
    expect(new Set(texts).size).toBe(texts.length)
    expect(bank.filter((b) => b.use !== null)).toHaveLength(texts.length)
  })

  it('a second run only tops up: nothing placed moves', async () => {
    const { repo, writes, bank } = fakeRepo({ topics: [1], bankPerTopic: 6 })
    await splitQuestionBank(repo, 'p1')
    for (let i = 0; i < 20; i++) bank.push({ id: `late${i}`, programmeId: 'p1', dayNumber: 1, text: `late ${i}`, options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: null, use: null, createdAt: new Date(0) })
    const second = await splitQuestionBank(repo, 'p1')
    expect(second.assigned).toBe(topicNeed(1) - 6)
    expect(writes[1].assign.every((a) => a.id.startsWith('late'))).toBe(true)
  })

  it('leaves uploads nobody has approved, and unsorted ones', async () => {
    const { repo, bank, writes } = fakeRepo({ topics: [1], bankPerTopic: 4 })
    bank[0].pendingReview = true
    bank[1].dayNumber = null
    await splitQuestionBank(repo, 'p1')
    expect(writes[0].assign.map((a) => a.id).sort()).toEqual(['b1-2', 'b1-3'])
  })

  it('leaves an exam students have already sat as it is', async () => {
    const { repo, writes } = fakeRepo({ topics: [1, 2], bankPerTopic: 30, sat: [5] })
    await splitQuestionBank(repo, 'p1')
    expect(writes[0].exams.some((e) => e.examId === 'e5')).toBe(false)
  })

  it('needs a bank first', async () => {
    await expect(splitQuestionBank(fakeRepo().repo, 'p1')).rejects.toThrow(/upload the question banks first/)
  })
})

describe('the bank upload', () => {
  it('adds the read questions as spares, skipping ones already in any bank', async () => {
    const { repo, bank } = fakeRepo({ topics: [3], bankPerTopic: 2 })
    let seen: string[] = []
    const out = await importBankQuestions(repo, 'p1', 7, `${bankFolder('p1', 7)}/x.pdf`, async (t) => {
      seen = t.existing.map((e) => e.text)
      return { questions: [q('New one')], leftOut: [{ number: 4, text: '', reason: 'not_read' as const }] }
    })
    expect(seen).toEqual(['T3 Q0', 'T3 Q1'])
    expect(out).toEqual({ added: 1, leftOut: [{ number: 4, text: '', reason: 'not_read' }], total: 1 })
    expect(bank.at(-1)).toMatchObject({ dayNumber: 7, use: null, text: 'New one' })
  })

  it('refuses an upload from another topic folder', async () => {
    await expect(importBankQuestions(fakeRepo().repo, 'p1', 7, `${bankFolder('p1', 8)}/x.pdf`, async () => ({ questions: [] }))).rejects.toThrow(/does not belong/)
  })

  it('clearing a topic removes only its spares', async () => {
    const { repo, bank } = fakeRepo({ topics: [4], bankPerTopic: 3 })
    bank[0].use = 'daily'
    expect(await clearSpareBank(repo, 'p1', 4)).toEqual({ removed: 2 })
    expect(bank).toHaveLength(1)
  })

  it('the overview says how many are waiting and which topics are short', async () => {
    const { repo } = fakeRepo({ topics: [1], bankPerTopic: 15 })
    const o = await getBankOverview(repo, 'p1')
    expect(o.total).toBe(15)
    expect(o.toSplit).toBe(12)
    expect(o.short.every((s) => s.dayNumber === 1)).toBe(true)
    expect(o.topics[0]).toMatchObject({ dayNumber: 1, total: 15, spare: 15, need: 12 })
  })
})

describe('the AI only fills gaps', () => {
  it('a topic whose quick check came from the bank keeps it when the notes are read again', async () => {
    const { repo, bank, generated } = fakeRepo({ topics: [1], bankPerTopic: 1 })
    bank[0].use = 'daily'
    await repo.upsertDay('p1', { dayNumber: 1, title: 'Day 1', titleMl: null, notes: null })
    const reader = { read: async () => ({ title: 'Rivers', titleMl: null, keyFacts: ['a'], questions: [q('AI one')], source: 'ai' as const }) }
    const out = await generateDayContent(repo, reader, async () => ({ bytes: new Uint8Array([1]), contentType: 'application/pdf', fileName: 'n.pdf' }), 'p1', 1, null)
    expect(out.questions).toBe(0)
    expect(generated[0].questions).toBeNull()
  })
})

describe('the mega exam clock', () => {
  // 2026-01-01 is day 1, so 2026-01-25 is day 25: the first mega is open.
  const today = '2026-01-25'

  it('a mega exam gives 90 minutes, less what was already used', async () => {
    const { repo } = fakeRepo()
    expect((await getExamForTaking(repo, 'u1', 'e25', today)).secondsLeft).toBe(5400)
    await tickExam(repo, 'u1', 'e25', 15, today, new Date(0))
    expect((await getExamForTaking(repo, 'u1', 'e25', today)).secondsLeft).toBe(5385)
  })

  it('time away from the page is not counted: a heartbeat adds only what it reports', async () => {
    const { repo } = fakeRepo()
    await tickExam(repo, 'u1', 'e25', 15, today, new Date(0))
    // back an hour later: the next heartbeat still adds only its own 10 seconds
    const out = await tickExam(repo, 'u1', 'e25', 10, today, new Date(3_600_000))
    expect(out.secondsLeft).toBe(5400 - 25)
  })

  it('a 5-day exam has no clock', async () => {
    const { repo } = fakeRepo()
    expect((await getExamForTaking(repo, 'u1', 'e20', '2026-01-20')).secondsLeft).toBeNull()
    expect(await tickExam(repo, 'u1', 'e20', 10, '2026-01-20')).toEqual({ secondsLeft: null })
  })
})

describe('fillExamFromBank', () => {
  it('fills a 5-day window from its own topics only, 5 per topic', async () => {
    const all = Array.from({ length: 90 }, (_, i) => i + 1)
    const { repo, writes, bank } = fakeRepo({ topics: all, bankPerTopic: 30 })
    const out = await fillExamFromBank(repo, 'p1', 'e10', () => 0.3)
    expect(out).toMatchObject({ added: 25, short: [], waiting: 0 })
    expect(writes).toHaveLength(1)
    expect(writes[0].exams.map((e) => e.examId)).toEqual(['e10'])
    const used = bank.filter((b) => b.use !== null)
    expect(new Set(used.map((b) => b.use))).toEqual(new Set(['exam-10']))
    expect(used.every((b) => b.dayNumber! >= 6 && b.dayNumber! <= 10)).toBe(true)
    expect((await fillExamFromBank(repo, 'p1', 'e10')).added).toBe(0)
  })

  it('fills a mega by weight: 4 per topic for days 1–25', async () => {
    const all = Array.from({ length: 90 }, (_, i) => i + 1)
    const { repo, bank } = fakeRepo({ topics: all, bankPerTopic: 30 })
    expect((await fillExamFromBank(repo, 'p1', 'e25')).added).toBe(100)
    expect(bank.filter((b) => b.use === 'exam-25' && b.dayNumber === 3)).toHaveLength(4)
    expect(bank.filter((b) => b.use === 'exam-25' && b.dayNumber! > 25)).toHaveLength(0)
  })

  it('refuses an exam students have sat', async () => {
    const { repo } = fakeRepo({ topics: [6], bankPerTopic: 30, sat: [10] })
    await expect(fillExamFromBank(repo, 'p1', 'e10')).rejects.toThrow()
  })
})
