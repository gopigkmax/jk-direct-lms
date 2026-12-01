import { describe, it, expect } from 'vitest'
import { isStaleBuild, readServedBuildId } from './app-version'

/**
 * The bias under every case here: an unknown answer must never raise the
 * banner. Someone in the middle of their work is interrupted only when we are certain the
 * page is behind, and a flaky network, an expired session and a half-deployed
 * server all produce answers that are merely unreadable.
 */
describe('isStaleBuild', () => {
  it('is true only when both ids are known and they differ', () => {
    expect(isStaleBuild('abc123', 'def456')).toBe(true)
  })

  it('is false when the page is on the build the server is serving', () => {
    expect(isStaleBuild('abc123', 'abc123')).toBe(false)
  })

  it('is false before the first answer has arrived', () => {
    expect(isStaleBuild('abc123', null)).toBe(false)
  })

  it('is false when either side is missing, empty or not a string', () => {
    expect(isStaleBuild('', 'def456')).toBe(false)
    expect(isStaleBuild('abc123', '')).toBe(false)
    expect(isStaleBuild(undefined, 'def456')).toBe(false)
    expect(isStaleBuild('abc123', 42)).toBe(false)
    expect(isStaleBuild(null, null)).toBe(false)
  })
})

describe('readServedBuildId', () => {
  it('takes the id out of a well-formed answer', () => {
    expect(readServedBuildId({ buildId: 'abc123' })).toBe('abc123')
  })

  it('refuses anything else, rather than inventing a mismatch', () => {
    // An HTML error page parsed as JSON, a 401 body, a truncated response: all
    // of these must read as "don't know", never as "you are out of date".
    expect(readServedBuildId({ error: 'Please sign in again.' })).toBeNull()
    expect(readServedBuildId({ buildId: '' })).toBeNull()
    expect(readServedBuildId({ buildId: 7 })).toBeNull()
    expect(readServedBuildId('abc123')).toBeNull()
    expect(readServedBuildId(null)).toBeNull()
  })
})
