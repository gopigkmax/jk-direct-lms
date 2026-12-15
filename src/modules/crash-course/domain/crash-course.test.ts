import { describe, expect, it } from 'vitest'
import { countdownLabel, daysToGo, isLive, isOver, normalizeSettings, normalizeTopic } from './crash-course'

const base = { enabled: true, heading: 'CBA Mains', subtitle: null, examOn: '2026-12-19' }

describe('visibility', () => {
  it('is live while switched on, through the whole exam day', () => {
    expect(isLive(base, '2026-12-16')).toBe(true)
    expect(isLive(base, '2026-12-19')).toBe(true)
  })
  it('hides itself after the night of the exam day', () => {
    expect(isLive(base, '2026-12-20')).toBe(false)
    expect(isOver(base, '2026-12-20')).toBe(true)
    expect(isOver(base, '2026-12-19')).toBe(false)
  })
  it('stays hidden while switched off', () => {
    expect(isLive({ ...base, enabled: false }, '2026-12-16')).toBe(false)
  })
  it('has no end without a date', () => {
    expect(isLive({ enabled: true, examOn: null }, '2030-01-01')).toBe(true)
  })
})

describe('countdown', () => {
  it('counts the days', () => {
    expect(daysToGo('2026-12-19', '2026-12-16')).toBe(3)
    expect(countdownLabel('2026-12-19', '2026-12-16')).toBe('3 days to go')
    expect(countdownLabel('2026-12-19', '2026-12-18')).toBe('Exam tomorrow')
    expect(countdownLabel('2026-12-19', '2026-12-19')).toBe('Exam today')
    expect(countdownLabel(null, '2026-12-19')).toBeNull()
  })
})

describe('normalizeSettings', () => {
  it('changes only what was sent', () => {
    expect(normalizeSettings({ enabled: false }, base)).toEqual({ ...base, enabled: false })
  })
  it('clears the date and the subtitle', () => {
    expect(normalizeSettings({ examOn: '', subtitle: ' ' }, { ...base, subtitle: 'x' })).toMatchObject({ examOn: null, subtitle: null })
  })
  it('rejects an empty heading and a bad date', () => {
    expect(() => normalizeSettings({ heading: '  ' }, base)).toThrow()
    expect(() => normalizeSettings({ examOn: '19/12/2026' }, base)).toThrow()
  })
})

describe('normalizeTopic', () => {
  it('defaults the time and trims the name', () => {
    expect(normalizeTopic({ title: '  Company Law ' })).toEqual({ title: 'Company Law', durationMinutes: 20 })
  })
  it('rejects a missing name or a bad time', () => {
    expect(() => normalizeTopic({ title: '' })).toThrow()
    expect(() => normalizeTopic({ title: 'x', durationMinutes: 0 })).toThrow()
    expect(() => normalizeTopic({ title: 'x', durationMinutes: 1.5 })).toThrow()
  })
})
