import { describe, expect, it } from 'vitest'
import { normalizeSettings, normalizeTopic } from './advanced-topics'

const base = { enabled: true, subtitle: null }

describe('normalizeSettings', () => {
  it('changes only what was sent', () => {
    expect(normalizeSettings({ enabled: false }, base)).toEqual({ ...base, enabled: false })
  })
  it('clears the subtitle, and refuses one that is too long', () => {
    expect(normalizeSettings({ subtitle: ' ' }, { ...base, subtitle: 'x' })).toEqual(base)
    expect(() => normalizeSettings({ subtitle: 'x'.repeat(161) }, base)).toThrow()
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
