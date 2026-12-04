import { describe, expect, it } from 'vitest'
import { BLANK, blankToWords, isBlankRight, isOrdinaryAnswer, moveBlank, normalizeAnswer, normalizeBlankQuestion, resizeBlank, splitAtBlank, wordsToBlank } from './blank-answer'

describe('normalizeAnswer', () => {
  it('ignores case, punctuation, spacing and a leading article', () => {
    expect(normalizeAnswer('  The  Vasco-da-Gama. ')).toBe('vasco da gama')
  })
  it('keeps Malayalam letters and vowel signs', () => {
    expect(normalizeAnswer('തിരുവനന്തപുരം')).toBe('തിരുവനന്തപുരം')
  })
})

describe('isBlankRight', () => {
  it('accepts the answer however it is cased or spaced', () => {
    expect(isBlankRight('vasco da gama', 'Vasco da Gama')).toBe(true)
    expect(isBlankRight('VascodaGama', 'Vasco da Gama')).toBe(true)
  })
  it('accepts an alternative spelling', () => {
    expect(isBlankRight('Thiruvananthapuram', 'Trivandrum', ['Thiruvananthapuram'])).toBe(true)
  })
  it('forgives one slip in a longer English word', () => {
    expect(isBlankRight('Kozhikod', 'Kozhikode')).toBe(true)
  })
  it('is strict on short words and numbers', () => {
    expect(isBlankRight('1948', '1947')).toBe(false)
    expect(isBlankRight('Goa', 'Gao')).toBe(false)
  })
  it('rejects a different answer and an empty one', () => {
    expect(isBlankRight('Calicut', 'Kochi')).toBe(false)
    expect(isBlankRight('  ', 'Kochi')).toBe(false)
  })
})

describe('normalizeBlankQuestion', () => {
  it('tidies the gap to one standard blank', () => {
    const q = normalizeBlankQuestion({ text: 'Vasco da Gama landed at ________ in 1498.', answer: 'Kappad', acceptedAnswers: 'Kappadu, kappad' })
    expect(q.text).toBe(`Vasco da Gama landed at ${BLANK} in 1498.`)
    expect(q.acceptedAnswers).toEqual(['Kappadu'])
  })
  it('needs exactly one gap', () => {
    expect(() => normalizeBlankQuestion({ text: 'No gap here', answer: 'x' })).toThrow(/one gap/)
    expect(() => normalizeBlankQuestion({ text: '___ and ___', answer: 'x' })).toThrow(/one gap/)
  })
  it('refuses an answer that is already in the sentence', () => {
    expect(() => normalizeBlankQuestion({ text: 'Kochi is in Kerala; _____ is a port.', answer: 'Kochi' })).toThrow(/already/)
  })
  it('splits around the gap', () => {
    expect(splitAtBlank(`A ${BLANK} B`)).toEqual({ before: 'A ', after: ' B' })
  })
})

describe('case never matters', () => {
  it('marks an answer right in capitals, small letters or mixed', () => {
    for (const typed of ['ALFRED NOBEL', 'alfred nobel', 'aLfReD nObEl', 'Alfred Nobel']) expect(isBlankRight(typed, 'Alfred Nobel')).toBe(true)
    expect(isBlankRight('STOCKHOLM', 'Stockholm')).toBe(true)
    expect(isBlankRight('kerala', 'KERALA', [])).toBe(true)
    expect(isBlankRight('THIRUVANANTHAPURAM', 'Trivandrum', ['Thiruvananthapuram'])).toBe(true)
  })
})

describe('isOrdinaryAnswer', () => {
  it('flags a gap over an ordinary verb, adjective or small word', () => {
    for (const a of ['awarded', 'Awarded', 'started', 'is', 'the', 'known as', 'set up', 'famous']) expect(isOrdinaryAnswer(a)).toBe(true)
  })
  it('lets every kind of fact through', () => {
    for (const a of ['Alfred Nobel', 'Stockholm', '1901', 'six', 'Physics', 'Jnanpith Award', 'Article 21', 'Periyar', 'President', 'awarded in 1901']) {
      expect(isOrdinaryAnswer(a)).toBe(false)
    }
  })
})

describe('editing the gap word by word', () => {
  it('opens a stored question as words with the answer marked, punctuation kept outside', () => {
    expect(blankToWords('The Nobel Prize was started by _____.', 'Alfred Nobel')).toEqual({
      words: ['The', 'Nobel', 'Prize', 'was', 'started', 'by', 'Alfred', 'Nobel.'],
      start: 6,
      end: 7,
    })
  })
  it('round-trips back to the same sentence and answer', () => {
    for (const [text, answer] of [
      ['The Nobel Prize was started by _____.', 'Alfred Nobel'],
      ['_____ is the longest river in Kerala.', 'Periyar'],
      ['The first prizes were given in _____ (Stockholm).', '1901'],
      ['Jnanpith (_____) is a literary award.', '1961'],
    ]) expect(wordsToBlank(blankToWords(text, answer))).toEqual({ text, answer })
  })
  it('hides a tapped word, then moves and widens the gap word by word', () => {
    const b = blankToWords('The Nobel Prize was started by Alfred Nobel.', '')
    expect(b.start).toBe(-1)
    const picked = { ...b, start: 4, end: 4 }
    expect(wordsToBlank(picked)).toEqual({ text: 'The Nobel Prize was _____ by Alfred Nobel.', answer: 'started' })
    const moved = moveBlank(moveBlank(picked, 1), 1)
    expect(wordsToBlank(moved)).toEqual({ text: 'The Nobel Prize was started by _____ Nobel.', answer: 'Alfred' })
    expect(wordsToBlank(resizeBlank(moved, 1))).toEqual({ text: 'The Nobel Prize was started by _____.', answer: 'Alfred Nobel' })
    expect(resizeBlank(resizeBlank(moved, -1), -1)).toEqual(moved) // never narrower than one word
    expect(moveBlank(resizeBlank(moved, 1), 1)).toEqual(resizeBlank(moved, 1)) // stops at the end
  })
})
