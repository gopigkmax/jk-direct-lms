/**
 * Where each menu item sits on the phone's half-circle dial (./arc-menu.tsx). Pure maths, no React.
 *
 * Home is always the top centre. Smart Topics sits just left of it and Tasks just right: the three
 * main places. Every other item goes outward from there, alternating left and right in menu order.
 * Slots are fixed, so Home stays centred even when someone can't see Tasks.
 */

/** The three main places, left to right, around the centre. */
export const MAIN_SLOTS: Record<string, number> = { '/smart-topics': -1, '/dashboard': 0, '/tasks': 1 }

/** Main places are drawn larger. */
export const isMain = (href: string) => href in MAIN_SLOTS

/** Slot per href: 0 is the top centre, negative to the left, positive to the right. */
export function arcSlots(hrefs: string[]): Map<string, number> {
  const slots = new Map<string, number>()
  let next = 2
  let left = true
  for (const href of hrefs) {
    if (href in MAIN_SLOTS) {
      slots.set(href, MAIN_SLOTS[href])
      continue
    }
    slots.set(href, left ? -next : next)
    if (!left) next += 1
    left = !left
  }
  return slots
}

/** The angle between two neighbouring slots, in degrees, so the outermost ones still sit on the arc. */
export function slotStep(slots: Iterable<number>): number {
  const reach = Math.max(1, ...[...slots].map(Math.abs))
  return 180 / (2 * reach + 1)
}

/** A slot's angle in degrees: 90 is straight up, 180 the far left, 0 the far right. */
export const slotAngle = (slot: number, step: number) => 90 - slot * step

/** A slot's centre relative to the hub, in px (y grows upward). */
export function slotPoint(slot: number, step: number, radius: number) {
  const a = (slotAngle(slot, step) * Math.PI) / 180
  return { x: Math.cos(a) * radius, y: Math.sin(a) * radius }
}

/**
 * The slot a finger at (dx, dy) from the hub points at — the nearest one within half a step — or
 * null on the hub, past the dial, or below it. `deadZone` is the hub's radius.
 */
export function slotAt(dx: number, dy: number, slots: number[], step: number, deadZone: number, reach: number): number | null {
  const dist = Math.hypot(dx, dy)
  if (dist < deadZone || dist > reach || dy < -12) return null
  const angle = (Math.atan2(Math.max(dy, 0), dx) * 180) / Math.PI
  let best: number | null = null
  let gap = Infinity
  for (const s of slots) {
    const d = Math.abs(slotAngle(s, step) - angle)
    if (d < gap) {
      gap = d
      best = s
    }
  }
  return gap <= step / 2 + 0.001 ? best : null
}
