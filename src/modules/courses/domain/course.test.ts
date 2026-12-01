import { describe, expect, it } from 'vitest'
import {
  CourseValidationError,
  normalizeNewCourse,
  normalizeNewLesson,
  normalizeVideoUrl,
} from './course'

describe('normalizeNewCourse', () => {
  it('trims the title and empties a blank description', () => {
    expect(normalizeNewCourse({ title: '  LDC   2026 ', description: '  ' })).toEqual({
      title: 'LDC 2026',
      description: null,
    })
  })
  it('requires a title', () => {
    expect(() => normalizeNewCourse({ title: '   ' })).toThrow(CourseValidationError)
  })
})

describe('normalizeVideoUrl', () => {
  it('accepts https links and treats blank as none', () => {
    expect(normalizeVideoUrl('https://youtu.be/abc')).toBe('https://youtu.be/abc')
    expect(normalizeVideoUrl('')).toBeNull()
  })
  it('rejects non-http schemes and garbage', () => {
    expect(() => normalizeVideoUrl('javascript:alert(1)')).toThrow(CourseValidationError)
    expect(() => normalizeVideoUrl('not a url')).toThrow(CourseValidationError)
  })
})

describe('normalizeNewLesson', () => {
  it('keeps notes and validates the video link', () => {
    expect(normalizeNewLesson({ title: 'Indian History 1', notes: ' Mauryas ', videoUrl: '' })).toEqual({
      title: 'Indian History 1',
      notes: 'Mauryas',
      videoUrl: null,
    })
  })
})
