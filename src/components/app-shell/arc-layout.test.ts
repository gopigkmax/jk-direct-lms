import { describe, expect, it } from 'vitest'
import { arcSlots, slotAt, slotPoint, slotStep } from './arc-layout'

const STUDENT = ['/dashboard', '/smart-topics', '/tasks', '/purchases', '/progress']
const DIRECTOR = ['/dashboard', '/smart-topics', '/tasks', '/purchases/admin', '/progress', '/settings']

describe('the phone dial', () => {
  it('puts Home in the centre, Smart Topics on its left and Tasks on its right', () => {
    const s = arcSlots(STUDENT)
    expect(s.get('/dashboard')).toBe(0)
    expect(s.get('/smart-topics')).toBe(-1)
    expect(s.get('/tasks')).toBe(1)
  })

  it('places the rest outward, alternating left and right', () => {
    const s = arcSlots(DIRECTOR)
    expect([s.get('/purchases/admin'), s.get('/progress'), s.get('/settings')]).toEqual([-2, 2, -3])
  })

  it('spreads five items evenly: two on each side of Home, mirror images', () => {
    const s = arcSlots(['/dashboard', '/smart-topics', '/tasks', '/purchases/admin', '/progress'])
    expect([...s.values()].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2])
    const step = slotStep(s.values())
    const left = slotPoint(-2, step, 140)
    const right = slotPoint(2, step, 140)
    expect(left.x).toBeCloseTo(-right.x)
    expect(left.y).toBeCloseTo(right.y)
  })

  it('keeps Home centred when someone cannot see Tasks', () => {
    const s = arcSlots(['/dashboard', '/smart-topics', '/progress'])
    expect(s.get('/dashboard')).toBe(0)
    expect(s.get('/progress')).toBe(-2)
  })

  it('points at the slot a finger is over, and nothing on the hub', () => {
    const slots = [...arcSlots(DIRECTOR).values()]
    const step = slotStep(slots)
    const home = slotPoint(0, step, 140)
    const smart = slotPoint(-1, step, 140)
    expect(slotAt(home.x, home.y, slots, step, 80, 230)).toBe(0)
    expect(slotAt(smart.x, smart.y, slots, step, 80, 230)).toBe(-1)
    expect(slotAt(0, 40, slots, step, 80, 230)).toBeNull()
  })

  it('leaves room between neighbouring icons on a 360px phone', () => {
    // The radius the menu uses at 360px (width / 2 - 38), and the larger main icon (56px) next to any icon.
    const radius = 360 / 2 - 38
    const slots = [...arcSlots(DIRECTOR).values()].sort((a, b) => a - b)
    const step = slotStep(slots)
    for (let i = 1; i < slots.length; i++) {
      const a = slotPoint(slots[i - 1], step, radius)
      const b = slotPoint(slots[i], step, radius)
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(56 + 4)
    }
  })
})
