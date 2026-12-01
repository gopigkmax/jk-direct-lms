'use client'

import { useCallback, useEffect, useState } from 'react'
import { NOTES_CHANGED, intelApi, type NoteView } from './intel-client'

/**
 * Notes on one place (a record when `record` is given), or all of them. Re-read when any
 * note changes on the page, every 2 minutes, and every 20 s while one is being worked on.
 */
export function useNotes(place?: string, record?: string) {
  const [notes, setNotes] = useState<NoteView[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])
  useEffect(() => {
    let live = true
    intelApi
      .notes(place, place ? (record ?? '') : undefined)
      .then((r) => {
        if (!live) return
        setNotes(r)
        setError(null)
      })
      .catch((e: Error) => live && setError(e.message))
    return () => {
      live = false
    }
  }, [place, record, tick])
  useEffect(() => {
    window.addEventListener(NOTES_CHANGED, reload)
    return () => window.removeEventListener(NOTES_CHANGED, reload)
  }, [reload])
  const working = notes?.some((n) => n.note.state === 'refreshing') ?? false
  useEffect(() => {
    const t = setInterval(reload, working ? 20_000 : 120_000)
    return () => clearInterval(t)
  }, [reload, working])
  return { notes, error, reload }
}

/** How many notes are new to this person (the nav badge). */
export function useUnreadNotes(enabled: boolean) {
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let live = true
    const load = () => intelApi.unread().then((n) => live && setUnread(n)).catch(() => {})
    void load()
    window.addEventListener(NOTES_CHANGED, load)
    const t = setInterval(load, 120_000)
    return () => {
      live = false
      window.removeEventListener(NOTES_CHANGED, load)
      clearInterval(t)
    }
  }, [enabled])
  return unread
}
