import { NextResponse } from 'next/server'
import { requireAccess } from '@/modules/access/session'
import { parsePlaceReports } from '@/modules/intel/domain/intel-notes'
import { reportPlaces } from '@/modules/intel/application/use-cases'
import { metabuilder } from '@/modules/intel/infrastructure/metabuilder-client'
import { intelError } from '@/modules/intel/infrastructure/http'

/**
 * Places a page rendered (<AgentNotes place=…/>), passed on to MetaBuilder so the agent
 * knows where notes can go. Names are checked (a slug, an in-app address); nothing of the
 * app's data goes with them.
 */
export async function POST(req: Request) {
  try {
    await requireAccess()
    const body = await req.json().catch(() => null)
    return NextResponse.json({ reported: await reportPlaces(metabuilder, parsePlaceReports(body)) })
  } catch (err) {
    return intelError(err)
  }
}
