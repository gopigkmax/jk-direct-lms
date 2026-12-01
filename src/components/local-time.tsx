'use client'

import { useSyncExternalStore } from 'react'
import { APP_CONFIG } from '@/app-config'

/**
 * A timestamp in the READER's own clock, not the server's.
 *
 * Timestamps are stored in UTC and the server (Railway) runs in UTC, so a time
 * formatted during the server render lands in the wrong part of the reader's
 * day. This formats in the browser's zone after hydration, and in
 * `APP_CONFIG.timeZone` for the first paint.
 *
 * `useSyncExternalStore` is the one hook that lets a value differ between the
 * server render and the client without a hydration mismatch.
 */
const subscribe = () => () => {}
const browserZone = (): string | undefined => undefined // Intl: use the browser's zone
const serverZone = (): string | undefined => APP_CONFIG.timeZone

export function useDisplayTimeZone(): string | undefined {
  return useSyncExternalStore(subscribe, browserZone, serverZone)
}

const FORMATS: Record<'time' | 'day' | 'dateTime', Intl.DateTimeFormatOptions> = {
  time: { hour: 'numeric', minute: '2-digit' },
  day: { day: 'numeric', month: 'short', year: 'numeric' },
  dateTime: { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' },
}

export function LocalTime({
  value,
  mode = 'dateTime',
  className,
}: {
  value: Date | string
  mode?: keyof typeof FORMATS
  className?: string
}) {
  const timeZone = useDisplayTimeZone()
  const date = typeof value === 'string' ? new Date(value) : value
  return (
    <time dateTime={date.toISOString()} className={className}>
      {date.toLocaleString(APP_CONFIG.locale, { ...FORMATS[mode], timeZone })}
    </time>
  )
}
