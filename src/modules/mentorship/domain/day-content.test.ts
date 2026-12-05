import { describe, expect, it } from 'vitest'
import { normalizeDayContent } from './day-content'

const q = (over: Partial<{ question: string; options: string[]; correct_option: number; explanation: string }> = {}) => ({
  question: 'In which year was the SNDP Yogam founded?',
  options: ['1903', '1888', '1924', '1936'],
  correct_option: 0,
  explanation: 'Sree Narayana Guru founded the SNDP Yogam in 1903.',
  ...over,
})
/** Keeps the order: the "random" source always picks the last slot. */
const noShuffle = () => 0.999

describe('normalizeDayContent', () => {
  it('tidies the title and keeps exactly 5 facts and 10 questions', () => {
    const out = normalizeDayContent(
      {
        title: '  "Kerala Renaissance."  ',
        title_ml: null,
        key_facts: Array.from({ length: 9 }, (_, i) => `Fact ${i + 1}`),
        questions: Array.from({ length: 14 }, (_, i) => q({ question: `Question ${i}?` })),
      },
      noShuffle,
    )
    expect(out.title).toBe('Kerala Renaissance')
    expect(out.keyFacts).toHaveLength(5)
    expect(out.questions).toHaveLength(10)
  })

  it('drops bad questions and repeats instead of guessing', () => {
    const out = normalizeDayContent(
      {
        title: 'Rivers',
        title_ml: 'നദികൾ',
        key_facts: ['  ', 'Periyar is the longest river in Kerala', 'periyar is the longest river in kerala'],
        questions: [
          q({ question: '' }),
          q({ options: ['1903', '1888', '1924'] }), // only three options
          q({ options: ['1903', '1888', '1924', '1903'] }), // the same option twice
          q({ correct_option: 4 }), // no such option
          q({ options: ['1903', '1888', '1924', 'All of the above'] }),
          q(),
          q(), // the same question again
        ],
      },
      noShuffle,
    )
    expect(out.questions).toHaveLength(1)
    expect(out.questions[0]).toMatchObject({ text: 'In which year was the SNDP Yogam founded?', options: ['1903', '1888', '1924', '1936'], correctIndex: 0 })
    expect(out.keyFacts).toEqual(['Periyar is the longest river in Kerala'])
    expect(out.titleMl).toBe('നദികൾ')
  })

  it('shuffles the options but keeps the right answer marked', () => {
    let n = 0
    const random = () => [0.1, 0.7, 0.3][n++ % 3]
    const [out] = normalizeDayContent({ title: 'x', title_ml: null, key_facts: [], questions: [q()] }, random).questions
    expect([...out.options].sort()).toEqual(['1888', '1903', '1924', '1936'])
    expect(out.options[out.correctIndex]).toBe('1903')
  })

  it('returns an empty draft for unreadable notes', () => {
    expect(normalizeDayContent({ title: null, title_ml: null, key_facts: [], questions: [] })).toEqual({
      title: null,
      titleMl: null,
      keyFacts: [],
      questions: [],
      source: 'ai',
    })
  })
})
