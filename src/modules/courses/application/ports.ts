import type { CourseEntity, LessonEntity } from '../domain/course'

/** Port the use-cases depend on; Prisma implements it, tests fake it. */
export interface CourseRepository {
  listCourses(opts: { includeDrafts: boolean }): Promise<CourseEntity[]>
  findCourse(id: string): Promise<CourseEntity | null>
  createCourse(data: { title: string; description: string | null }): Promise<CourseEntity>
  setPublished(id: string, published: boolean): Promise<CourseEntity>
  listLessons(courseId: string): Promise<LessonEntity[]>
  addLesson(
    courseId: string,
    data: { title: string; notes: string | null; videoUrl: string | null },
  ): Promise<LessonEntity>
}
