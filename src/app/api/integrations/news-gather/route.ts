// @public-route: called by the news timer (a Railway cron service), not a person — authenticated by its Bearer NEWS_GATHER_SECRET.
import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { env } from '@/env'
import { jsonError } from '@/modules/shared/api'
import { gatherNews } from '@/modules/updates/application/gather'
import { gatherDeps } from '@/modules/updates/infrastructure/news-sources'
import { syncExamProgramme } from '@/modules/updates/application/exam-programme'
import { programmeDeps } from '@/modules/updates/infrastructure/psc-exam-programme'
import { dateInIst } from '@/modules/tasks/domain/task'

class NewsGatherNotConfiguredError extends Error {
  constructor() {
    super('news gathering timer is not configured (NEWS_GATHER_SECRET is not set)')
    this.name = 'NewsGatherNotConfiguredError'
  }
}

function authorized(req: Request, secret: string): boolean {
  const got = Buffer.from(req.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

/** Check the PSC and news feeds; new stories wait on /updates for staff to approve. Nothing is published here. */
export async function POST(req: Request) {
  try {
    if (!env.NEWS_GATHER_SECRET) throw new NewsGatherNotConfiguredError()
    if (!authorized(req, env.NEWS_GATHER_SECRET)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const now = new Date()
    const [news, exams] = await Promise.all([gatherNews(gatherDeps, now), syncExamProgramme(programmeDeps, dateInIst(now), now)])
    return NextResponse.json({ ...news, exams })
  } catch (err) {
    return jsonError(err)
  }
}
