import { describe, expect, it } from 'vitest'
import { activeModuleHref, splitForDock } from './modules'

describe('the phone dock', () => {
  const all = ['/dashboard', '/smart-topics', '/advanced-topics', '/tasks', '/purchases', '/progress', '/settings']

  it('keeps Home, Smart Topics, Tasks and Progress on the dock, in menu order, and fans out the rest', () => {
    expect(splitForDock(all)).toEqual({ dock: ['/dashboard', '/smart-topics', '/tasks', '/progress'], fan: ['/advanced-topics', '/purchases', '/settings'] })
  })

  it('tops the dock up from the rest when someone cannot see a preferred place, Settings last', () => {
    expect(splitForDock(['/dashboard', '/purchases', '/progress', '/settings', '/intelligence'])).toEqual({
      dock: ['/dashboard', '/purchases', '/progress', '/intelligence'],
      fan: ['/settings'],
    })
  })

  it('needs no fan when everything fits', () => {
    expect(splitForDock(['/dashboard', '/purchases'])).toEqual({ dock: ['/dashboard', '/purchases'], fan: [] })
  })
})

describe('which menu entry a page sits under', () => {
  it('keeps the Smart Topics screens under Smart Topics', () => {
    for (const p of ['/smart-topics', '/smart-topics/day/4', '/smart-topics/exam/e1', '/smart-topics/p1/day/4']) expect(activeModuleHref(p)).toBe('/smart-topics')
  })

  it('puts the set-up screens under Settings, even though they live under /smart-topics', () => {
    for (const p of ['/smart-topics/p1/configure', '/smart-topics/p1/day/4/edit', '/smart-topics/p1/exam/e1', '/updates', '/settings/papers']) expect(activeModuleHref(p)).toBe('/settings')
  })

  it('matches the other modules by their address', () => {
    expect(activeModuleHref('/advanced-topics/t1')).toBe('/advanced-topics')
    expect(activeModuleHref('/tasks/t1')).toBe('/tasks')
    expect(activeModuleHref('/purchases/admin')).toBe('/purchases')
    expect(activeModuleHref('/dashboard')).toBe('/dashboard')
    expect(activeModuleHref('/admin')).toBeNull()
  })
})
