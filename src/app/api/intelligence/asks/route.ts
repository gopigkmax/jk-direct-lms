import { NextResponse } from 'next/server'
import { requireAccess } from '@/modules/access/session'
import { askNote, askSuggestions } from '@/modules/intel/application/use-cases'
import { noteStore } from '@/modules/intel/infrastructure/prisma-note-store'
import { metabuilder } from '@/modules/intel/infrastructure/metabuilder-client'
import { intelError, viewerOf } from '@/modules/intel/infrastructure/http'

/** GET ?place= — asks the team already made on records of this place (one tap repeats one). */
export async function GET(req: Request) {
  try {
    await requireAccess()
    const place = new URL(req.url).searchParams.get('place') ?? ''
    return NextResponse.json({ asks: await askSuggestions(metabuilder, place) })
  } catch (err) {
    return intelError(err)
  }
}

/** POST {place, record_id?, record_label?, text} — a one-tap ask; the note arrives when it is ready. */
export async function POST(req: Request) {
  try {
    const session = await requireAccess()
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    return NextResponse.json({ note: await askNote(noteStore, metabuilder, viewerOf(session), body) })
  } catch (err) {
    return intelError(err)
  }
}
