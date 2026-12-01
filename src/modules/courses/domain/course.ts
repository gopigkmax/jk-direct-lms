/**
 * COURSES domain — pure logic, ZERO I/O. A course (e.g. "LDC 2026") holds
 * ordered lessons (classes); each lesson has written notes and an optional
 * video link.
 */

export interface CourseEntity {
  id: string
  title: string
  description: string | null
  published: boolean
  createdAt: Date
  updatedAt: Date
}

export interface LessonEntity {
  id: string
  courseId: string
  title: string
  notes: string | null
  videoUrl: string | null
  position: number
  createdAt: Date
  updatedAt: Date
}

export class CourseValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CourseValidationError'
  }
}

export class CourseNotFoundError extends Error {
  constructor(id: string) {
    super(`course ${id} not found`)
    this.name = 'CourseNotFoundError'
  }
}

const MAX_TITLE = 200
const MAX_DESCRIPTION = 2000
const MAX_NOTES = 50_000

function cleanTitle(raw: string | null | undefined): string {
  const title = (raw ?? '').trim().replace(/\s+/g, ' ')
  if (title.length === 0) throw new CourseValidationError('title is required')
  if (title.length > MAX_TITLE) {
    throw new CourseValidationError(`title must be ${MAX_TITLE} characters or fewer`)
  }
  return title
}

function optionalText(raw: string | null | undefined, max: number, field: string): string | null {
  const text = (raw ?? '').trim()
  if (text.length === 0) return null
  if (text.length > max) throw new CourseValidationError(`${field} must be ${max} characters or fewer`)
  return text
}

export function normalizeNewCourse(input: { title?: string | null; description?: string | null }) {
  return {
    title: cleanTitle(input.title),
    description: optionalText(input.description, MAX_DESCRIPTION, 'description'),
  }
}

/** A video link must be a plain http(s) URL — it is rendered as a link. */
export function normalizeVideoUrl(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim()
  if (value.length === 0) return null
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new CourseValidationError('video link is not a valid URL')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new CourseValidationError('video link must start with http:// or https://')
  }
  return url.toString()
}

export function normalizeNewLesson(input: {
  title?: string | null
  notes?: string | null
  videoUrl?: string | null
}) {
  return {
    title: cleanTitle(input.title),
    notes: optionalText(input.notes, MAX_NOTES, 'notes'),
    videoUrl: normalizeVideoUrl(input.videoUrl),
  }
}
