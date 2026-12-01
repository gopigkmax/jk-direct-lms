import 'server-only'
import { prisma } from '@/lib/db'
import { Prisma } from '@/generated/prisma/client'
import { isNewer, type IntelNoteRow } from '../domain/intel-notes'
import type { NoteStore, StoredNote } from '../application/ports'

/** The note mirror in Postgres (agent_note, agent_note_read). The only Prisma in this module. */
export const noteStore: NoteStore = {
  async upsertIfNewer(note: IntelNoteRow) {
    return prisma.$transaction(async (tx) => {
      // Locked, so two deliveries of one note cannot both think they are newest.
      const rows = await tx.$queryRaw<{ version: number; sourceUpdated: Date }[]>`
        SELECT version, "sourceUpdated" FROM agent_note WHERE id = ${note.id} FOR UPDATE`
      if (!isNewer(rows[0] ?? null, note)) return false
      const fields = {
        version: note.version,
        sourceUpdated: note.sourceUpdated,
        ownerEmail: note.ownerEmail,
        visibility: note.visibility,
        place: note.place,
        placeResource: note.placeResource,
        recordId: note.recordId,
        state: note.state,
        data: note.data as Prisma.InputJsonValue,
      }
      await tx.agentNote.upsert({ where: { id: note.id }, create: { id: note.id, ...fields }, update: fields })
      return true
    })
  },

  async claimNotify(note: IntelNoteRow, key: string) {
    const claimed = await prisma.agentNote.updateMany({
      where: {
        id: note.id,
        version: note.version,
        sourceUpdated: note.sourceUpdated,
        OR: [{ notifiedKey: null }, { notifiedKey: { not: key } }],
      },
      data: { notifiedKey: key },
    })
    return claimed.count > 0
  },

  async get(id: number) {
    const row = await prisma.agentNote.findUnique({ where: { id } })
    return row ? toStored(row, null) : null
  },

  async listFor(email: string, filter) {
    const rows = await prisma.agentNote.findMany({
      where: {
        state: { not: 'removed' },
        OR: [{ ownerEmail: email }, { visibility: 'app' }],
        ...(filter.place ? { place: filter.place } : {}),
        ...(filter.place && filter.recordId !== undefined ? { recordId: filter.recordId } : {}),
      },
      orderBy: { sourceUpdated: 'desc' },
      take: 200,
      include: { reads: { where: { email }, select: { version: true } } },
    })
    return rows.map((r) => toStored(r, r.reads[0]?.version ?? null))
  },

  async markRead(id: number, email: string, version: number) {
    await prisma.agentNoteRead.upsert({
      where: { noteId_email: { noteId: id, email } },
      create: { noteId: id, email, version },
      update: { version, readAt: new Date() },
    })
  },

  async newestUpdate() {
    const last = await prisma.agentNote.aggregate({ _max: { sourceUpdated: true } })
    return last._max.sourceUpdated ?? null
  },
}

function toStored(
  r: { id: number; version: number; ownerEmail: string | null; visibility: string; placeResource: string | null; state: string; data: unknown },
  readVersion: number | null,
): StoredNote {
  return {
    id: r.id,
    version: r.version,
    ownerEmail: r.ownerEmail,
    visibility: r.visibility,
    placeResource: r.placeResource,
    state: r.state,
    data: r.data as Record<string, unknown>,
    readVersion,
  }
}
