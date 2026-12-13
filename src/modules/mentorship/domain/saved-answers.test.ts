import { describe, expect, it } from 'vitest'
import { readSavedAnswers } from './programme'

describe('readSavedAnswers', () => {
  it('reads stored answers and drops anything unreadable', () => {
    const stored = [
      { kind: 'blank', text: 'Started by _____.', given: 'alfred nobel', right: true, answer: 'Alfred Nobel', options: [], correctIndex: 0, explanation: 'Nobel founded it.' },
      { text: 42 },
      null,
    ]
    expect(readSavedAnswers(stored)).toEqual([stored[0]])
  })
  it('is null when nothing was saved', () => {
    expect(readSavedAnswers(null)).toBeNull()
    expect(readSavedAnswers({})).toBeNull()
  })
})

describe('readSavedAnswers in two languages', () => {
  const answer = { kind: 'choice', text: 'Q', given: 0, right: true, answer: 'a', options: ['a', 'b'], correctIndex: 0, explanation: null }

  it('keeps the Malayalam the student met', () => {
    const ml = { text: 'ചോദ്യം', options: ['ക', 'ഖ'], explanation: null }
    expect(readSavedAnswers([{ ...answer, ml }])?.[0].ml).toEqual(ml)
  })

  it('drops an unreadable Malayalam, not the answer', () => {
    expect(readSavedAnswers([{ ...answer, ml: { text: 1 } }])).toEqual([answer])
  })
})
