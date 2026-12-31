import { NextResponse, after } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { keepAliveJson } from '@/lib/keep-alive'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { ADVANCED_UPLOAD_FOLDER, saveReadTopics } from '@/modules/advanced-topics/application/advanced-topics'
import { AdvancedTopicsValidationError } from '@/modules/advanced-topics/domain/advanced-topics'
import { aiRepeatFinder } from '@/modules/advanced-topics/infrastructure/ai-repeat-finder'
import { translateInBackground } from '@/modules/advanced-topics/infrastructure/background-translation'
import { readTopicsFromFile } from '@/modules/advanced-topics/infrastructure/ai-topic-reader'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'
import { loadPaperSource } from '@/modules/mentorship/infrastructure/notes-files'

// Reading a long file can take a few minutes.
export const maxDuration = 300

/** Step 2: the file is in the bucket. The AI names its topic and copies the questions out for the director to check; then the file is deleted. Nothing is saved yet. */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('advanced-topic:manage')
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string }
    const key = body.key ?? ''
    const filename = body.filename ?? 'file'
    const contentType = body.contentType ?? ''
    if (!key.startsWith(`${ADVANCED_UPLOAD_FOLDER}/`)) throw new AdvancedTopicsValidationError('that upload does not belong here')
    // Minutes of silence would get the connection cut, so the answer is kept alive while the AI reads.
    return keepAliveJson(async () => {
      try {
        const { bytes } = await confirmUpload(getStorage(), key, contentType)
        const source = await loadPaperSource({ storageKey: key, contentType, filename, bytes })
        const titles = (await advancedTopicsRepository.listTopics()).map((t) => t.title)
        return NextResponse.json(await readTopicsFromFile(source, filename, session.user?.id ?? null, titles))
      } finally {
        // The questions are on the director's screen; the file is no longer needed.
        await getStorage().deleteObject(key).catch(() => undefined)
      }
    }, jsonError)
  } catch (err) {
    return jsonError(err)
  }
}

/** Step 3: Save. The questions as the director left them go into their topic; repeats are taken out and the other language is added. */
export async function PUT(req: Request) {
  try {
    const session = await requirePermission('advanced-topic:manage')
    const body = (await req.json()) as { filename?: string; topics?: unknown; questionLimit?: string; durationMinutes?: string }
    const out = await saveReadTopics(advancedTopicsRepository, body.filename || 'file', body.topics, body, { finder: aiRepeatFinder, actorId: session.user?.id ?? null })
    const added = out.topics.reduce((n, t) => n + t.added, 0)
    await recordActivity(activityRepository, { ...actorIds(session), action: 'advanced_topics.file_read', subjectKind: 'advanced_topics', subjectId: 'main', summary: `Saved ${added} Advanced Topics questions from a file` })
    after(() => translateInBackground(session.user?.id ?? null))
    return NextResponse.json(out, { status: 201 })
  } catch (err) {
    return jsonError(err)
  }
}
