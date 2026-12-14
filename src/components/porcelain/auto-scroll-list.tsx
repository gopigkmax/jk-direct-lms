'use client'

import { Children, Fragment, useEffect, useRef, useState } from 'react'

/** One row every few seconds — slow enough to read. */
const STEP_MS = 4500
/** After a touch, wheel or click, wait this long before moving again. */
const REST_MS = 6000

/**
 * A list that moves up one row at a time, round and round, like a vertical carousel. It moves only when
 * the rows don't all fit, holds still while pointed at or focused, and never moves for people who asked
 * their device for less motion. Every row must be the same height.
 */
export function AutoScrollList({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLUListElement>(null)
  const [loop, setLoop] = useState(false)
  const count = Children.count(children)

  // Loop only when the rows overflow and motion is welcome.
  useEffect(() => {
    const list = ref.current
    if (!list) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    const measure = () => {
      const row = list.firstElementChild as HTMLElement | null
      setLoop(!calm.matches && !!row && row.offsetHeight * count > list.clientHeight + 1)
    }
    const watch = new ResizeObserver(measure)
    watch.observe(list)
    calm.addEventListener('change', measure)
    return () => {
      watch.disconnect()
      calm.removeEventListener('change', measure)
    }
  }, [count])

  // The second copy is there only to be seen: keyboards and screen readers get each story once. After every
  // render, because a refresh can swap a story without changing how many there are.
  useEffect(() => {
    if (!loop) return
    Array.from(ref.current?.children ?? [])
      .slice(count)
      .forEach((row) => {
        row.setAttribute('aria-hidden', 'true')
        row.querySelectorAll('a').forEach((a) => (a.tabIndex = -1))
      })
  })

  useEffect(() => {
    const list = ref.current
    if (!list || !loop) return
    let restUntil = 0
    const rest = () => (restUntil = Date.now() + REST_MS)
    const timer = setInterval(() => {
      if (document.hidden || Date.now() < restUntil || list.matches(':hover, :focus-within')) return
      const row = (list.firstElementChild as HTMLElement).offsetHeight
      // Past the first copy, jump back by exactly one copy — it looks the same, so nobody sees it.
      if (list.scrollTop >= row * count - 1) list.scrollTop -= row * count
      list.scrollTo({ top: (Math.round(list.scrollTop / row) + 1) * row, behavior: 'smooth' })
    }, STEP_MS)

    const events = ['touchstart', 'touchend', 'wheel', 'pointerdown'] as const
    events.forEach((e) => list.addEventListener(e, rest, { passive: true }))
    return () => {
      clearInterval(timer)
      events.forEach((e) => list.removeEventListener(e, rest))
      list.scrollTop = 0
    }
  }, [loop, count])

  return (
    <ul ref={ref} className={className}>
      {children}
      {loop && <Fragment key="again">{children}</Fragment>}
    </ul>
  )
}
