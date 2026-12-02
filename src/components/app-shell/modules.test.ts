import { describe, expect, it } from 'vitest'
import { activeModuleHref } from './modules'

describe('which menu entry a page sits under', () => {
  it('keeps the Smart Topics screens under Smart Topics', () => {
    for (const p of ['/smart-topics', '/smart-topics/day/4', '/smart-topics/exam/e1', '/smart-topics/p1/day/4']) expect(activeModuleHref(p)).toBe('/smart-topics')
  })

  it('puts the set-up screens under Configure, even though they live under /smart-topics', () => {
    for (const p of ['/smart-topics/p1/configure', '/smart-topics/p1/day/4/edit', '/smart-topics/p1/exam/e1', '/updates', '/settings/papers']) expect(activeModuleHref(p)).toBe('/settings')
  })

  it('matches the other modules by their address', () => {
    expect(activeModuleHref('/tasks/t1')).toBe('/tasks')
    expect(activeModuleHref('/purchases/admin')).toBe('/purchases')
    expect(activeModuleHref('/dashboard')).toBe('/dashboard')
    expect(activeModuleHref('/admin')).toBeNull()
  })
})
