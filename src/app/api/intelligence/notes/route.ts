import { NextResponse } from 'next/server'
import { requireAccess } from '@/modules/access/session'
import { listNotes, syncIfDue } from '@/modules/intel/application/use-cases'
import { noteStore } from '@/modules/intel/infrastructure/prisma-note-store'
import { metabuilder } from '@/modules/intel/infrastructure/metabuilder-client'
import { intelError, viewerOf } from '@/modules/intel/infrastructure/http'

/**
 * MetaBuilder Intelligence notes this person may see: theirs or shared, and only on
 * pages they can see (the note's place says which permission sees it).
 * `?place=` one place; `&record=` one record of it. Also heals the mirror hourly.
 */
export async function GET(req: Request) {
  try {
    const session = await requireAccess()
    void syncIfDue(noteStore, metabuilder)
    const url = new URL(req.url)
    const place = url.searchParams.get('place') ?? undefined
    const record = url.searchParams.get('record') ?? undefined
    return NextResponse.json({ notes: await listNotes(noteStore, viewerOf(session), { place, recordId: record }) })
  } catch (err) {
    return intelError(err)
  }
}
