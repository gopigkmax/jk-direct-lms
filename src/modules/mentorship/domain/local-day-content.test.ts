import { describe, expect, it } from 'vitest'
import { offlineDayContent, titleFromFilename } from './local-day-content'

describe('offline day content', () => {
  it('names the day from the file name and reads nothing else', () => {
    expect(offlineDayContent('03-water-metro_notes.pdf')).toEqual({
      title: 'Water metro notes',
      titleMl: null,
      keyFacts: [],
      questions: [],
      source: 'offline',
    })
  })

  it('cleans file names', () => {
    expect(titleFromFilename('water metro.pdf')).toBe('Water metro')
    expect(titleFromFilename('.pdf')).toBeNull()
  })
})
