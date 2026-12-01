import { NextResponse } from 'next/server'
import { requirePermission, sessionCan } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { getStorage } from '@/modules/storage/application/storage'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { authoriseFile } from '@/modules/mentorship/application/use-cases'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'

/**
 * The ORIGINAL file. Managers only: students never get the PDF, only watermarked-in-the-browser
 * page images from /pages/[n] (so a download can't be forwarded).
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission('smart-topic:manage')
    const { id } = await ctx.params
    const file = await authoriseFile(
      programmeRepository,
      id,
      { appUserId: session.user?.id ?? null, canManage: sessionCan(session, 'smart-topic:manage') },
      todayInAppZone(),
    )
    // The local dev store hands back a relative URL; a bucket hands back an absolute one.
    return NextResponse.redirect(new URL(await getStorage().presignDownload(file.storageKey), req.url))
  } catch (err) {
    return jsonError(err)
  }
}
