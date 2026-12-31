import { describe, expect, it } from 'vitest'
import { checkedQuestions, type ReadPaper } from '../domain/paper-reading'
import { readQuestionPaper, type QuestionPaperReader } from './question-paper'

const file = { filename: 'p.pdf', mediaType: 'application/pdf', data: new Uint8Array([1]) } as never
const reader = (questions: ReadPaper['questions']): QuestionPaperReader => ({ read: async () => ({ questions, duration_minutes: null, paper_code: null, booklet_code: null }) })
const q = (text: string, correct: number | null = 1) => ({ text, options: ['a', 'b', 'c', 'd'], correct_index: correct, explanation: null, number: null })

describe('saving the questions staff checked', () => {
  const ok = { text: 'Capital of Kerala?', options: ['a', 'b', 'c', 'd'], correctIndex: 1, explanation: null }
  it('takes them as edited, leaves out what the exam has, and stops at the room left', () => {
    expect(checkedQuestions([ok]).questions).toEqual([ok])
    expect(checkedQuestions([ok, { ...ok, text: 'Other?' }], { existingQuestions: [ok] }).questions.map((q) => q.text)).toEqual(['Other?'])
    expect(checkedQuestions([ok, { ...ok, text: 'Other?' }], { room: 1 }).questions).toHaveLength(1)
  })
  it('names the one that is not complete, and refuses nothing or only repeats', () => {
    expect(() => checkedQuestions([ok, { ...ok, options: ['a', '', 'c', 'd'] }])).toThrow(/question 2/)
    expect(() => checkedQuestions([{ ...ok, correctIndex: 9 }])).toThrow(/question 1/)
    expect(() => checkedQuestions([null])).toThrow(/question 1/)
    expect(() => checkedQuestions('x')).toThrow(/no questions/)
    expect(() => checkedQuestions([ok], { existingQuestions: [ok] })).toThrow(/already in this exam/)
  })
})

describe('reading a question paper into MCQs', () => {
  it('keeps the questions with a sure answer and skips repeats and unsure ones', async () => {
    const out = await readQuestionPaper(reader([q('Capital of Kerala?'), q('Unsure one', null), q('Already in')]), file, { label: 'Weekly exam', existing: [{ text: 'Already in', options: ['a', 'b', 'c', 'd'] }], room: 150 }, null)
    expect(out.questions.map((x) => x.text)).toEqual(['Capital of Kerala?'])
    expect(out.questions[0].correctIndex).toBe(1)
    expect(out.skipped).toBe(2)
  })

  it('keeps unfinished questions in their place when staff complete them on screen', async () => {
    const out = await readQuestionPaper(reader([q('One'), q('Unsure', null), { ...q('Three choices', 2), options: ['a', 'b', 'c'] }]), file, { label: 'x', existing: [], room: 10, keepOpen: true }, null)
    expect(out.questions.map((x) => [x.text, x.correctIndex, x.options.length])).toEqual([['One', 1, 4], ['Unsure', -1, 4], ['Three choices', 2, 4]])
    expect(out.leftOut).toEqual([])
  })

  it('keeps a reused stem whose choices differ', async () => {
    const out = await readQuestionPaper(reader([{ ...q('Find the odd one'), options: ['w', 'x', 'y', 'z'] }]), file, { label: 'x', existing: [{ text: 'Find the odd one', options: ['a', 'b', 'c', 'd'] }], room: 10 }, null)
    expect(out.questions).toHaveLength(1)
  })

  it('names what the reader could not read', async () => {
    const partly: QuestionPaperReader = { read: async () => ({ questions: [q('One')], notRead: [7], unread: [3], duration_minutes: null, paper_code: null, booklet_code: null }) }
    expect((await readQuestionPaper(partly, file, { label: 'x', existing: [], room: 10 }, null)).leftOut).toEqual([
      { number: 7, text: '', reason: 'not_read' },
      { number: null, text: 'Page 3', reason: 'page_unread' },
    ])
  })

  it('stops at the room the exam has left', async () => {
    const out = await readQuestionPaper(reader([q('One'), q('Two'), q('Three')]), file, { label: 'x', existing: [], room: 2 }, null)
    expect(out.questions).toHaveLength(2)
    expect(out.skipped).toBe(1)
  })

  it('says so when nothing could be read, or the file could not be opened', async () => {
    await expect(readQuestionPaper(reader([]), file, { label: 'x', existing: [], room: 10 }, null)).rejects.toThrow(/no multiple-choice questions/)
    await expect(readQuestionPaper(reader([q('One')]), null, { label: 'x', existing: [], room: 10 }, null)).rejects.toThrow(/could not be opened/)
  })
})
