import { describe, expect, it } from 'vitest'
import { normalizeDayContent } from './day-content'

const q = (over: Partial<{ text: string; options: string[]; correct_index: number; explanation: string }> = {}) => ({
  text: 'Who founded SNDP?',
  options: ['Sree Narayana Guru', 'Ayyankali', 'Chattampi Swamikal', 'Vagbhatananda'],
  correct_index: 0,
  explanation: 'Sree Narayana Guru founded the SNDP Yogam in 1903.',
  ...over,
})

describe('normalizeDayContent', () => {
  it('tidies the title, caps facts at 7 and questions at 5', () => {
    const out = normalizeDayContent({
      title: '  "Kerala Renaissance."  ',
      title_ml: null,
      key_facts: Array.from({ length: 9 }, (_, i) => `Fact ${i + 1}`),
      questions: Array.from({ length: 7 }, (_, i) => q({ text: `Question ${i}?` })),
    })
    expect(out.title).toBe('Kerala Renaissance')
    expect(out.keyFacts).toHaveLength(7)
    expect(out.questions).toHaveLength(5)
  })

  it('drops bad questions instead of guessing', () => {
    const out = normalizeDayContent({
      title: 'Rivers',
      title_ml: 'നദികൾ',
      key_facts: ['  ', 'Periyar is the longest river in Kerala'],
      questions: [
        q({ correct_index: 9 }), // out of range
        q({ options: ['same', 'same', 'x', 'y'] }), // duplicate choices
        q({ text: '' }),
        q(),
      ],
    })
    expect(out.questions).toHaveLength(1)
    expect(out.keyFacts).toEqual(['Periyar is the longest river in Kerala'])
    expect(out.titleMl).toBe('നദികൾ')
  })

  it('returns an empty draft for an unreadable file', () => {
    expect(normalizeDayContent({ title: null, title_ml: null, key_facts: [], questions: [] })).toEqual({
      title: null,
      titleMl: null,
      keyFacts: [],
      questions: [],
      source: 'ai',
    })
  })
})
