import 'server-only'
import { NextResponse } from 'next/server'
import { sessionCan, type AccessSession } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import type { Viewer } from '../domain/intel-notes'

/** The signed-in person as the notes see them: their email and their permission keys. */
export function viewerOf(session: AccessSession): Viewer {
  return { email: session.email ?? '', can: (p) => sessionCan(session, p) }
}

/** jsonError, plus the module's own "not allowed" (the application layer cannot import access). */
export function intelError(err: unknown): NextResponse {
  if (err instanceof Error && err.name === 'IntelForbiddenError') {
    return NextResponse.json({ error: err.message }, { status: 403 })
  }
  return jsonError(err)
}
