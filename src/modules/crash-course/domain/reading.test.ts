import { describe, expect, it } from 'vitest'
import { joinReadTopics, minutesFor, titleFromFile } from './reading'

const q = (text: string, correct: number | null = 1) => ({ text, options: ['a', 'b', 'c', 'd'], correct_index: correct, answer_printed: true, explanation: null })

describe('joinReadTopics', () => {
  it('makes one topic of a file, however many headings it holds, in page order', () => {
    const { topics } = joinReadTopics(
      [{ topics: [{ title: 'Rivers', questions: [q('one')] }, { title: 'Disaster Management', questions: [q('two')] }] }, { topics: [{ title: 'ദുരന്ത നിവാരണം', questions: [q('three')] }] }],
      'file',
    )
    expect(topics.map((t) => t.title)).toEqual(['Rivers'])
    expect(topics[0].questions.map((x) => x.text)).toEqual(['one', 'two', 'three'])
  })
  it('takes the name from the first heading found, even after pages without one', () => {
    const { topics } = joinReadTopics([{ topics: [{ title: null, questions: [q('one')] }] }, { topics: [{ title: 'Company Law', questions: [q('two')] }] }], 'file')
    expect(topics.map((t) => [t.title, t.questions.length])).toEqual([['Company Law', 2]])
  })
  it('tidies a heading printed in capitals', () => {
    expect(joinReadTopics([{ topics: [{ title: 'BANKING REGULATION', questions: [q('one')] }] }], 'f').topics[0].title).toBe('Banking Regulation')
  })
  it('names a headingless file after the file, and drops questions with no sure answer', () => {
    const r = joinReadTopics([{ topics: [{ title: null, questions: [q('one'), q('two', null)] }] }], 'Banking set 1')
    expect(r.topics[0].title).toBe('Banking set 1')
    expect(r.topics[0].questions).toHaveLength(1)
    expect(r.skipped).toBe(1)
  })
  it('leaves out a topic whose questions were all dropped', () => {
    expect(joinReadTopics([{ topics: [{ title: 'X', questions: [q('one', null)] }] }], 'f').topics).toEqual([])
  })
})

describe('helpers', () => {
  it('names a topic from a file name', () => expect(titleFromFile('company-law_set1.pdf')).toBe('company law set1'))
  it('sets a time of about a minute a question', () => {
    expect(minutesFor(2)).toBe(5)
    expect(minutesFor(40)).toBe(40)
    expect(minutesFor(500)).toBe(120)
  })
})
