import { describe, expect, it } from 'vitest'
import { normalizeDayContent } from './day-content'

const q = (over: Partial<{ sentence: string; answer: string; also_accept: string[]; explanation: string }> = {}) => ({
  sentence: 'The SNDP Yogam was founded in _____.',
  answer: '1903',
  also_accept: [],
  explanation: 'Sree Narayana Guru founded the SNDP Yogam in 1903.',
  ...over,
})

describe('normalizeDayContent', () => {
  it('tidies the title and keeps exactly 5 facts and 5 questions', () => {
    const out = normalizeDayContent({
      title: '  "Kerala Renaissance."  ',
      title_ml: null,
      key_facts: Array.from({ length: 9 }, (_, i) => `Fact ${i + 1}`),
      questions: Array.from({ length: 7 }, (_, i) => q({ sentence: `Question ${i} is about _____.` })),
    })
    expect(out.title).toBe('Kerala Renaissance')
    expect(out.keyFacts).toHaveLength(5)
    expect(out.questions).toHaveLength(5)
  })

  it('drops bad questions and repeats instead of guessing', () => {
    const out = normalizeDayContent({
      title: 'Rivers',
      title_ml: 'നദികൾ',
      key_facts: ['  ', 'Periyar is the longest river in Kerala', 'periyar is the longest river in kerala'],
      questions: [
        q({ sentence: 'No gap in this one.' }),
        q({ answer: '' }),
        q({ sentence: 'Founded in 1903, _____ in 1903.' }), // answer already in the sentence
        q(),
        q(), // the same question again
      ],
    })
    expect(out.questions).toHaveLength(1)
    expect(out.questions[0]).toMatchObject({ answer: '1903', text: 'The SNDP Yogam was founded in _____.' })
    expect(out.keyFacts).toEqual(['Periyar is the longest river in Kerala'])
    expect(out.titleMl).toBe('നദികൾ')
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

describe('ordinary-word gaps', () => {
  it('drops an AI question whose gap is an ordinary word and keeps the fact questions', () => {
    const out = normalizeDayContent({
      title: 'Nobel Prize',
      title_ml: null,
      key_facts: [],
      questions: [
        q({ sentence: 'Nobel Prize history includes who started it, the six fields and where each is _____.', answer: 'awarded', explanation: 'x' }),
        q({ sentence: 'The Nobel Prize was started by _____.', answer: 'Alfred Nobel', explanation: 'x' }),
        q({ sentence: 'The first Nobel Prizes were given in _____.', answer: '1901', explanation: 'x' }),
      ],
    })
    expect(out.questions.map((x) => x.answer)).toEqual(['Alfred Nobel', '1901'])
  })
})
