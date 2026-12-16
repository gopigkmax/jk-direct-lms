import { NextResponse, after } from 'next/server'
import { actorIds, requirePermission } from '@/modules/access/session'
import { jsonError } from '@/modules/shared/api'
import { recordActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { getStorage } from '@/modules/storage/application/storage'
import { confirmUpload } from '@/modules/storage/application/uploads'
import { CRASH_UPLOAD_FOLDER, importPapers } from '@/modules/crash-course/application/crash-course'
import { CrashCourseValidationError } from '@/modules/crash-course/domain/crash-course'
import { aiRepeatFinder } from '@/modules/crash-course/infrastructure/ai-repeat-finder'
import { translateInBackground } from '@/modules/crash-course/infrastructure/background-translation'
import { readTopicsFromFile } from '@/modules/crash-course/infrastructure/ai-topic-reader'
import { crashCourseRepository } from '@/modules/crash-course/infrastructure/prisma-crash-course-repository'
import { loadPaperSource } from '@/modules/mentorship/infrastructure/notes-files'

// Reading a long file can take a few minutes.
export const maxDuration = 300

/** Step 2: the file is in the bucket. The AI names its topics and copies their questions in; then the file is deleted. */
export async function POST(req: Request) {
  try {
    const session = await requirePermission('task:manage')
    const body = (await req.json()) as { key?: string; filename?: string; contentType?: string; questionLimit?: string; durationMinutes?: string }
    const key = body.key ?? ''
    const filename = body.filename ?? 'file'
    const contentType = body.contentType ?? ''
    if (!key.startsWith(`${CRASH_UPLOAD_FOLDER}/`)) throw new CrashCourseValidationError('that upload does not belong here')
    try {
      const out = await importPapers(crashCourseRepository, filename, async () => {
        const { bytes } = await confirmUpload(getStorage(), key, contentType)
        const source = await loadPaperSource({ storageKey: key, contentType, filename, bytes })
        const { heading } = await crashCourseRepository.getCourse()
        const titles = (await crashCourseRepository.listTopics()).map((t) => t.title)
        return readTopicsFromFile(source, filename, heading, session.user?.id ?? null, titles)
      }, body, { finder: aiRepeatFinder, actorId: session.user?.id ?? null })
      const added = out.topics.reduce((n, t) => n + t.added, 0)
      await recordActivity(activityRepository, { ...actorIds(session), action: 'crash_course.file_read', subjectKind: 'crash_course', subjectId: 'main', summary: `Read ${added} crash course questions in ${out.topics.length} topics from a file` })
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
