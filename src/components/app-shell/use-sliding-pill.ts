'use client'

import { useLayoutEffect, useRef, useState } from 'react'

export interface PillBox {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Where the menu's highlight belongs: the box of the element matching `selector`, measured inside
 * the container, so one pill can slide from entry to entry. Null until measured (and when no entry
 * is selected) — the entry then draws its own highlight, so server HTML looks right.
 */
export function useSlidingPill<T extends HTMLElement>(activeKey: string, selector: string) {
  const ref = useRef<T>(null)
  const [box, setBox] = useState<PillBox | null>(null)

  useLayoutEffect(() => {
    const host = ref.current
    if (!host) return
    const measure = () => {
      const on = host.querySelector<HTMLElement>(selector)
      if (!on || !on.offsetWidth) return setBox(null)
      // Offsets, not client rects: a pressed (scaled) entry must not skew the measure.
      let x = 0
      let y = 0
      for (let el: HTMLElement | null = on; el && el !== host; el = el.offsetParent as HTMLElement | null) {
        x += el.offsetLeft
        y += el.offsetTop
      }
      setBox({ x, y, width: on.offsetWidth, height: on.offsetHeight })
    }
    // Now, so the pill moves with the tap; the observer only handles later size changes (fonts arriving, the screen turning).
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    for (const child of host.children) observer.observe(child)
    return () => observer.disconnect()
  }, [activeKey, selector])

  return [ref, box] as const
}
