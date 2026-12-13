import { describe, expect, it } from 'vitest'
import { readSort, readTranslation } from './translation'

const q = { text: 'When did the Vaikom Satyagraha begin?', options: ['1924', '1925', '1930', '1936'], explanation: null }
const ml = { text: 'വൈക്കം സത്യാഗ്രഹം ആരംഭിച്ചത് എന്ന്?', options: ['1924', '1925', '1930', '1936'], explanation: null }

describe('reading a translation', () => {
  it('keeps our English whatever the model sends back for it', () => {
    const [out] = readTranslation([q], { items: [{ n: 1, english: { ...q, options: ['1', '2', '3', '4'] }, malayalam: ml, doubt: null }] })
    expect(out.options).toEqual(q.options)
    expect(out.ml?.text).toBe(ml.text)
    expect(out.note).toBeNull()
  })

  it('takes the English from the model when the paper was in Malayalam', () => {
    const [out] = readTranslation([ml], { items: [{ n: 1, english: q, malayalam: { ...ml, text: 'x' }, doubt: 'check the date' }] })
    expect(out.text).toBe(q.text)
    expect(out.ml?.text).toBe(ml.text)
    expect(out.note).toBe('check the date')
  })

  it('leaves a question untranslated when an option is missing', () => {
    const [out] = readTranslation([q], { items: [{ n: 1, english: q, malayalam: { ...ml, options: ['1924'] }, doubt: null }] })
    expect(out.ml).toBeNull()
  })
})

describe('sorting into topics', () => {
  it('accepts only real topics, and leaves the rest unsorted', () => {
    const topics = [{ dayNumber: 3, title: 'Vaikom', titleMl: null, keyFacts: [] }]
    expect(readSort(3, topics, { items: [{ n: 1, day: 3 }, { n: 2, day: 40 }] })).toEqual([3, null, null])
  })
})
