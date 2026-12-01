import { NextResponse } from 'next/server'
import { requireAccess } from '@/modules/access/session'
import { IntelNotFoundError, changeNote, markRead } from '@/modules/intel/application/use-cases'
import { noteStore } from '@/modules/intel/infrastructure/prisma-note-store'
import { metabuilder } from '@/modules/intel/infrastructure/metabuilder-client'
import { intelError, viewerOf } from '@/modules/intel/infrastructure/http'

/**
 * POST /api/intelligence/notes/:id/read                         they opened it
 * POST /api/intelligence/notes/:id/(react|refresh|repeat|visibility|accept|remove)
 *   made in MetaBuilder as them; who may do what is MetaBuilder's rule (the owner,
 *   except react/accept), and a note's form checks its own permission here.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string; op: string }> }) {
  try {
    const session = await requireAccess()
    const { id: rawId, op } = await params
    const id = Number(rawId)
    if (!Number.isInteger(id) || id <= 0) throw new IntelNotFoundError('No such note.')
    const viewer = viewerOf(session)
    if (op === 'read') {
      await markRead(noteStore, viewer, id)
      return NextResponse.json({ ok: true })
    }
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    return NextResponse.json({ note: await changeNote(noteStore, metabuilder, viewer, id, op, body) })
  } catch (err) {
    return intelError(err)
  }
}
