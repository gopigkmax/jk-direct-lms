import { describe, expect, it } from 'vitest'
import { examSlots } from './schedule'
import { examDayOf, examPaperSize, examUse, megaShare, planSplit, quotasFor, summarizeBank, topicNeed, type BankItem } from './question-split'

const bankFor = (topic: number, n: number, prefix = 'q'): BankItem[] => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${topic}-${i}`, dayNumber: topic, use: null }))
const fullBank = (n = 100) => Array.from({ length: 90 }, (_, i) => bankFor(i + 1, n)).flat()

describe('the papers', () => {
  it('every mega and the final is exactly 100 questions', () => {
    for (const d of [25, 50, 75, 90]) expect(examPaperSize(d)).toBe(100)
  })

  it('every 5-day exam is 25 questions, 5 from each of its topics', () => {
    for (const slot of examSlots().filter((s) => s.kind === 'window')) expect(examPaperSize(slot.dayNumber)).toBe(25)
  })

  it('older topics get fewer questions in each later mega', () => {
    expect([25, 50, 75].map((d) => megaShare(d, 3))).toEqual([4, 1, 1])
    expect([25, 50, 75].map((d) => megaShare(d, 4))).toEqual([4, 1, 0])
    expect([50, 75].map((d) => megaShare(d, 30))).toEqual([3, 0])
    expect(megaShare(75, 60)).toBe(3)
  })

  it('the final has every topic at least once, and 2 from the topics no mega covered', () => {
    for (let t = 1; t <= 90; t++) expect(megaShare(90, t)).toBe(t > 80 ? 2 : 1)
  })
})

describe('a topic', () => {
  it('topic 1: 10 daily, its 5-day exam, then 4 / 1 / 1 / 1 in the megas', () => {
    expect(quotasFor(1)).toEqual([
      { use: 'daily', count: 10 },
      { use: 'exam-5', count: 5 },
      { use: 'exam-25', count: 4 },
      { use: 'exam-50', count: 1 },
      { use: 'exam-75', count: 1 },
      { use: 'exam-90', count: 1 },
    ])
    expect(topicNeed(1)).toBe(22)
  })

  it('topics 86–90 have no 5-day exam, only the quick check and the final', () => {
    expect(quotasFor(88)).toEqual([
      { use: 'daily', count: 10 },
      { use: 'exam-90', count: 2 },
    ])
  })

  it('no topic needs more than 22', () => {
    for (let t = 1; t <= 90; t++) expect(topicNeed(t)).toBeLessThanOrEqual(22)
  })
})

describe('planSplit', () => {
  it('gives every question at most one use, and fills every place from a full bank', () => {
    const bank = fullBank()
    const { assign, short } = planSplit(bank, { random: () => 0.5 })
    expect(short).toEqual([])
    expect(new Set(assign.map((a) => a.id)).size).toBe(assign.length)
    // each assigned question belongs to the topic it is used for
    for (const a of assign) expect(a.id.startsWith(`q${a.dayNumber}-`)).toBe(true)
    const perUse = new Map<string, number>()
    for (const a of assign) perUse.set(a.use, (perUse.get(a.use) ?? 0) + 1)
    expect(perUse.get('daily')).toBe(900)
    for (const d of [25, 50, 75, 90]) expect(perUse.get(examUse(d))).toBe(100)
    expect(perUse.get('exam-5')).toBe(25)
  })

  it('never moves a question that already has a use, and only tops up what is missing', () => {
    const bank = bankFor(1, 30)
    for (let i = 0; i < 10; i++) bank[i].use = 'daily'
    bank[10].use = 'exam-5'
    const { assign } = planSplit(bank, { random: () => 0 })
    expect(assign.some((a) => bank.findIndex((b) => b.id === a.id) <= 10)).toBe(false)
    expect(assign.filter((a) => a.use === 'daily')).toHaveLength(0)
    expect(assign.filter((a) => a.use === 'exam-5')).toHaveLength(4)
    expect(assign).toHaveLength(22 - 11)
  })

  it('a short topic fills its quick check first, then the exams in order, and reports the rest', () => {
    const { assign, short } = planSplit(bankFor(1, 12))
    expect(assign.filter((a) => a.use === 'daily')).toHaveLength(10)
    expect(assign.filter((a) => a.use === 'exam-5')).toHaveLength(2)
    expect(short[0]).toEqual({ dayNumber: 1, use: 'exam-5', missing: 3 })
    expect(short.map((s) => s.use)).toEqual(['exam-5', 'exam-25', 'exam-50', 'exam-75', 'exam-90'])
  })

  it('leaves an exam students have sat alone', () => {
    const { assign, short } = planSplit(bankFor(1, 40), { locked: new Set(['exam-5']) })
    expect(assign.some((a) => a.use === 'exam-5')).toBe(false)
    expect(short).toEqual([])
  })

  it('skips topics with no bank at all', () => {
    expect(planSplit([])).toEqual({ assign: [], short: [] })
  })
})

describe('summarizeBank', () => {
  it('counts the quick check, exams and spares per topic', () => {
    const bank: BankItem[] = [...bankFor(2, 5)]
    bank[0].use = 'daily'
    bank[1].use = 'exam-5'
    const row = summarizeBank(bank)[1]
    expect(row).toEqual({ dayNumber: 2, total: 5, daily: 1, exams: 1, spare: 3, need: 21 })
  })

  it('reads the exam day out of a use', () => {
    expect([examDayOf('exam-25'), examDayOf('daily'), examDayOf(null)]).toEqual([25, null, null])
  })
})
