import { describe, it, expect } from 'vitest'
import {
  normalizeNewRecord,
  completeRecord,
  RecordValidationError,
  type RecordEntity,
} from './record'

describe('normalizeNewRecord', () => {
  it('trims and defaults status to open', () => {
    expect(normalizeNewRecord({ title: '  Hello  ' })).toEqual({
      title: 'Hello',
      notes: null,
      status: 'open',
    })
  })

  it('coerces blank notes to null', () => {
    expect(normalizeNewRecord({ title: 'x', notes: '   ' }).notes).toBeNull()
  })

  it('rejects an empty title', () => {
    expect(() => normalizeNewRecord({ title: '   ' })).toThrow(RecordValidationError)
  })

  it('rejects an over-long title', () => {
    expect(() => normalizeNewRecord({ title: 'a'.repeat(201) })).toThrow(
      RecordValidationError,
    )
  })
})

describe('completeRecord', () => {
  const base: RecordEntity = {
    id: 'r1',
    title: 'x',
    notes: null,
    status: 'open',
    createdAt: new Date(0),
    updatedAt: new Date(0),
  }

  it('moves open → done', () => {
    expect(completeRecord(base).status).toBe('done')
  })

  it('is idempotent on an already-done record', () => {
    const done = { ...base, status: 'done' as const }
    expect(completeRecord(done)).toBe(done)
  })
})
