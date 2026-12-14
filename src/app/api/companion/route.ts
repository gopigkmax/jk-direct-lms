import { NextResponse } from 'next/server'
import { requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { fileInputKind, normalizeFileType, type LlmFile } from '@/modules/ai/domain/files'
import { openChat, runAction, sendMessage } from '@/modules/companion/application/use-cases'
import { CompanionValidationError, MAX_ATTACHMENT_BYTES, isAction } from '@/modules/companion/domain/companion'
import { companionDeps, companionPerson, toDto } from '@/modules/companion/infrastructure/deps'

export const maxDuration = 120

/** The person's chat with Mithra (with the day's hello, or the one "welcome back", when due). */
export async function GET() {
  try {
    const session = await requirePermission('companion:use')
    await requirePermission('progress:view-class') // staff only
    const person = companionPerson(session)
    const chat = await openChat(companionDeps(), person)
    return NextResponse.json({ mode: person.mode, aiLeft: chat.aiLeft, messages: chat.messages.map(toDto) })
  } catch (err) {
    return jsonError(err)
  }
}

/**
 * JSON `{ action }`: a button, answered from the app's data with no AI. JSON `{ text }`, or a form with
 * `text` and a photo/PDF `file`: a message the AI answers. The file is read for that answer, not kept.
 */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('companion:use')
    await requirePermission('progress:view-class') // staff only
    const person = companionPerson(session)
    const deps = companionDeps()

    if ((req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
      const form = await req.formData()
      const upload = form.get('file')
      let file: LlmFile | undefined
      if (upload instanceof File && upload.size > 0) {
        if (upload.size > MAX_ATTACHMENT_BYTES) throw new CompanionValidationError('That file is too big — up to 10 MB, please.')
        file = { bytes: new Uint8Array(await upload.arrayBuffer()), contentType: normalizeFileType(upload.type, upload.name), fileName: upload.name || 'photo' }
        fileInputKind(file) // only photos and PDFs (throws a 400 otherwise)
      }
      const { added, aiLeft } = await sendMessage(deps, person, form.get('text'), file)
      return NextResponse.json({ added: added.map(toDto), aiLeft })
    }

    const body = (await req.json().catch(() => ({}))) as { text?: unknown; action?: unknown }
    if (body.action !== undefined) {
      if (!isAction(body.action, person.mode)) return NextResponse.json({ error: 'Unknown button' }, { status: 400 })
      const { added } = await runAction(deps, person, body.action)
      return NextResponse.json({ added: added.map(toDto) })
    }
    const { added, aiLeft } = await sendMessage(deps, person, body.text)
    return NextResponse.json({ added: added.map(toDto), aiLeft })
  } catch (err) {
    return jsonError(err)
  }
}
