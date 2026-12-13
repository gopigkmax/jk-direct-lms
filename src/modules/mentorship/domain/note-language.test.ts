import { describe, expect, it } from 'vitest'
import { filesIn, languagesOf, noteLanguage } from './note-language'

const en = { id: 'a', language: 'en' }
const ml = { id: 'b', language: 'ml' }

describe('note languages', () => {
  it('reads anything unknown as English', () => {
    expect([noteLanguage('ml'), noteLanguage(undefined), noteLanguage('fr')]).toEqual(['ml', 'en', 'en'])
  })

  it('lists what is there, English first', () => {
    expect(languagesOf([ml, en])).toEqual(['en', 'ml'])
    expect(languagesOf([ml])).toEqual(['ml'])
    expect(languagesOf([])).toEqual([])
  })

  it('picks one language, or everything when that one is missing', () => {
    expect(filesIn([en, ml], 'ml')).toEqual([ml])
    expect(filesIn([ml], 'en')).toEqual([ml])
  })
})
