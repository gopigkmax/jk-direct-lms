import { NextResponse, after } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { ADVANCED_UPLOAD_FOLDER, importPapers } from '@/modules/advanced-topics/application/advanced-topics'
import { AdvancedTopicsValidationError } from '@/modules/advanced-topics/domain/advanced-topics'
import { aiRepeatFinder } from '@/modules/advanced-topics/infrastructure/ai-repeat-finder'
import { translateInBackground } from '@/modules/advanced-topics/infrastructure/background-translation'
import { readTopicsFromFile } from '@/modules/advanced-topics/infrastructure/ai-topic-reader'
import { advancedTopicsRepository } from '@/modules/advanced-topics/infrastructure/prisma-advanced-topics-repository'
import { loadPaperSource } from '@/modules/mentorship/infrastructure/notes-files'

// Reading a long file can take a few minutes.
export const maxDuration = 300

/** Step 2: the file is in the bucket. The AI names its topics and copies their questions in; then the file is deleted. */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('advanced-topic:manage')
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string; questionLimit?: string; durationMinutes?: string }
    const key = body.key ?? ''
    const filename = body.filename ?? 'file'
    const contentType = body.contentType ?? ''
    if (!key.startsWith(`${ADVANCED_UPLOAD_FOLDER}/`)) throw new AdvancedTopicsValidationError('that upload does not belong here')
    try {
      const out = await importPapers(advancedTopicsRepository, filename, async () => {
        const { bytes } = await confirmUpload(getStorage(), key, contentType)
        const source = await loadPaperSource({ storageKey: key, contentType, filename, bytes })
        const titles = (await advancedTopicsRepository.listTopics()).map((t) => t.title)
        return readTopicsFromFile(source, filename, session.user?.id ?? null, titles)
      }, body, { finder: aiRepeatFinder, actorId: session.user?.id ?? null })
      const added = out.topics.reduce((n, t) => n + t.added, 0)
      await recordActivity(activityRepository, { ...actorIds(session), action: 'advanced_topics.file_read', subjectKind: 'advanced_topics', subjectId: 'main', summary: `Read ${added} Advanced Topics questions in ${out.topics.length} topics from a file` })
      after(() => translateInBackground(session.user?.id ?? null))
      return NextResponse.json(out, { status: 201 })
    } finally {
      // The questions are in the database; the file is no longer needed.
      await getStorage().deleteObject(key).catch(() => undefined)
    }
  } catch (err) {
    return jsonError(err)
  }
}
