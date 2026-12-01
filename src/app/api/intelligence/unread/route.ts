import { NextResponse } from 'next/server'
import { requireAccess } from '@/modules/access/session'
import { listNotes } from '@/modules/intel/application/use-cases'
import { noteStore } from '@/modules/intel/infrastructure/prisma-note-store'
import { intelError, viewerOf } from '@/modules/intel/infrastructure/http'

/** How many notes are new to this person (the nav badge). */
export async function GET() {
  try {
    const session = await requireAccess()
    const notes = await listNotes(noteStore, viewerOf(session))
    return NextResponse.json({ unread: notes.filter((n) => n.unread).length })
  } catch (err) {
    return intelError(err)
  }
}
