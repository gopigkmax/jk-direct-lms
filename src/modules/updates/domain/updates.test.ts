import { describe, expect, it } from 'vitest'
import { UpdateValidationError, age, daysUntil, nextExam, normalizeExamDate, normalizeNews } from './updates'

describe('news', () => {
  it('accepts a PSC headline in Malayalam with a category', () => {
    expect(normalizeNews({ kind: 'psc', category: 'Notification', title: '  എൽ.ഡി.സി 2026   വിജ്ഞാപനം ഉടൻ ' })).toEqual({
      kind: 'psc',
      category: 'Notification',
      title: 'എൽ.ഡി.സി 2026 വിജ്ഞാപനം ഉടൻ',
      summary: null,
      link: null,
    })
  })

  it('rejects a category from the other kind, an empty headline and a bad link', () => {
    expect(() => normalizeNews({ kind: 'psc', category: 'Sports', title: 'x' })).toThrow(UpdateValidationError)
    expect(() => normalizeNews({ kind: 'affairs', category: 'Kerala', title: '  ' })).toThrow(UpdateValidationError)
    expect(() => normalizeNews({ kind: 'affairs', category: 'Kerala', title: 'x', link: 'javascript:alert(1)' })).toThrow(UpdateValidationError)
    expect(normalizeNews({ kind: 'affairs', category: 'Kerala', title: 'x', link: 'https://keralapsc.gov.in/x' }).link).toBe('https://keralapsc.gov.in/x')
  })
})

describe('exam calendar', () => {
  it('needs a name and a date that has not passed', () => {
    expect(() => normalizeExamDate({ title: 'LDC', examOn: '2026-11-20' }, '2026-11-27')).toThrow(UpdateValidationError)
    expect(normalizeExamDate({ title: 'LDC', place: 'Thrissur', examOn: '2026-12-14' }, '2026-11-27')).toMatchObject({ title: 'LDC', place: 'Thrissur' })
  })

  it('finds the nearest exam and counts the days to it', () => {
    const exams = [{ examOn: '2027-01-10' }, { examOn: '2026-11-26' }, { examOn: '2026-12-14' }]
    expect(nextExam(exams, '2026-11-27')).toEqual({ examOn: '2026-12-14' })
    expect(nextExam([{ examOn: '2026-11-27' }], '2026-11-27')).toEqual({ examOn: '2026-11-27' })
    expect(nextExam([], '2026-11-27')).toBeNull()
    expect(daysUntil('2026-11-27', '2026-12-14')).toBe(17)
  })
})

describe('age of a story', () => {
  const now = new Date('2026-11-27T10:00:00Z')
  it('reads like a news feed', () => {
    expect(age(new Date('2026-11-27T09:59:30Z'), now)).toBe('now')
    expect(age(new Date('2026-11-27T09:48:00Z'), now)).toBe('12m')
    expect(age(new Date('2026-11-27T07:00:00Z'), now)).toBe('3h')
    expect(age(new Date('2026-11-25T10:00:00Z'), now)).toBe('2d')
    expect(age(new Date('2026-11-01T10:00:00Z'), now)).toBe('1 Nov')
  })
})
