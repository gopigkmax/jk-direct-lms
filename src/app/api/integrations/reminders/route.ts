// @public-route: called by the reminder timer (a Railway cron service), not a person — authenticated by its Bearer REMINDER_SECRET.
import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { env } from '@/env'
import { prisma } from '@/lib/db'
import { jsonError } from '@/modules/shared/api'
import { sendDailyReminders } from '@/modules/push/application/daily-reminders'
import { SLOT_MINUTES, type ReminderSlot } from '@/modules/push/domain/reminders'
import { vapidCheck } from '@/modules/push/infrastructure/push-delivery'
import { reminderDeps } from '@/modules/push/infrastructure/reminder-deps'

class ReminderNotConfiguredError extends Error {
  constructor() {
    super('the reminder timer is not configured (REMINDER_SECRET is not set)')
    this.name = 'ReminderNotConfiguredError'
  }
}

function authorized(req: Request, secret: string): boolean {
  const got = Buffer.from(req.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

/**
 * Send this half-hour's push reminders (the timer calls it every 30 minutes; between slots it does nothing).
 * `?dry=1` counts who would hear what without sending and also reports whether the push keys are in place,
 * and `&slot=topic|staff|tasks|review|exam|missed` looks at any slot out of hours (dry runs only).
 */
export async function POST(req: Request) {
  try {
    if (!env.REMINDER_SECRET) throw new ReminderNotConfiguredError()
    if (!authorized(req, env.REMINDER_SECRET)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const url = new URL(req.url)
    const dry = url.searchParams.get('dry') === '1'
    const asked = url.searchParams.get('slot')
    const forceSlot = dry && asked && Object.hasOwn(SLOT_MINUTES, asked) ? (asked as ReminderSlot) : undefined
    const run = await sendDailyReminders(reminderDeps, new Date(), { dry, forceSlot })
    if (!dry) return NextResponse.json(run)
    const [devices, people] = await Promise.all([prisma.pushSubscription.count(), prisma.appUser.count({ where: { status: 'active', pushSubscriptions: { some: {} } } })])
    return NextResponse.json({ ...run, dry: true, push: { ...vapidCheck(), devices, people } })
  } catch (err) {
    return jsonError(err)
  }
}
