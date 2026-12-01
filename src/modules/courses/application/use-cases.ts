import {
  CourseNotFoundError,
  normalizeNewCourse,
  normalizeNewLesson,
  type CourseEntity,
  type LessonEntity,
} from '../domain/course'
import type { CourseRepository } from './ports'

/** Managers see drafts too; students see published courses only. */
export function listCourses(repo: CourseRepository, opts: { canManage: boolean }) {
  return repo.listCourses({ includeDrafts: opts.canManage })
}

export function createCourse(
  repo: CourseRepository,
  input: { title?: string | null; description?: string | null },
): Promise<CourseEntity> {
  return repo.createCourse(normalizeNewCourse(input))
}

export async function publishCourse(
  repo: CourseRepository,
  id: string,
  published: boolean,
): Promise<CourseEntity> {
  if (!(await repo.findCourse(id))) throw new CourseNotFoundError(id)
  return repo.setPublished(id, published)
}

/** A course and its lessons — or null when it doesn't exist or is a draft a student may not see. */
export async function getCourseWithLessons(
  repo: CourseRepository,
  id: string,
  opts: { canManage: boolean },
): Promise<{ course: CourseEntity; lessons: LessonEntity[] } | null> {
  const course = await repo.findCourse(id)
  if (!course || (!course.published && !opts.canManage)) return null
  return { course, lessons: await repo.listLessons(id) }
}

export async function addLesson(
  repo: CourseRepository,
  courseId: string,
  input: { title?: string | null; notes?: string | null; videoUrl?: string | null },
): Promise<LessonEntity> {
  if (!(await repo.findCourse(courseId))) throw new CourseNotFoundError(courseId)
  return repo.addLesson(courseId, normalizeNewLesson(input))
}
