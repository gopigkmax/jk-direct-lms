import { describe, expect, it } from 'vitest'
import { QUIZ_SIZE, pickQuiz, quizPool, quizSizeFor, shuffle } from './quiz'

/** A deterministic "random" source so the tests are repeatable. */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

describe('daily quiz', () => {
  const bank = Array.from({ length: 26 }, (_, i) => `q${i + 1}`)

  it('picks twenty different questions from a bigger bank', () => {
    const quiz = pickQuiz(bank, QUIZ_SIZE, seeded(7))
    expect(quiz).toHaveLength(20)
    expect(new Set(quiz).size).toBe(20)
    expect(quiz.every((q) => bank.includes(q))).toBe(true)
  })

  it('gives different questions on different tries', () => {
    const a = pickQuiz(bank, 5, seeded(1))
    const b = pickQuiz(bank, 5, seeded(99))
    expect(a).not.toEqual(b)
  })

  it('gives every question when the bank is small, and never invents any', () => {
    expect(pickQuiz(['a', 'b', 'c'], 5, seeded(3)).sort()).toEqual(['a', 'b', 'c'])
    expect(pickQuiz([], 5)).toEqual([])
    expect(quizSizeFor(26)).toBe(20)
    expect(quizSizeFor(3)).toBe(3)
    expect(quizSizeFor(0)).toBe(0)
  })

  it('does not change the original bank', () => {
    const copy = [...bank]
    shuffle(bank, seeded(5))
    expect(bank).toEqual(copy)
  })
})

describe('quizPool', () => {
  it('asks only the MCQs once a day has any, and the old blanks only when it has nothing else', () => {
    const blank = { id: 'b', answer: 'x' }
    const mcq = { id: 'm', answer: null }
    expect(quizPool([blank, mcq, blank]).map((q) => q.id)).toEqual(['m'])
    expect(quizPool([blank, blank]).map((q) => q.id)).toEqual(['b', 'b'])
    expect(quizPool([])).toEqual([])
  })
})
