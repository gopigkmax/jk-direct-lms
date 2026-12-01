import { prisma } from '@/lib/db'
import type { CourseRepository } from '../application/ports'

/** The only place in the courses module that knows about Prisma. */
export class PrismaCourseRepository implements CourseRepository {
  listCourses({ includeDrafts }: { includeDrafts: boolean }) {
    return prisma.course.findMany({
      where: includeDrafts ? undefined : { published: true },
      orderBy: { createdAt: 'desc' },
    })
  }

  findCourse(id: string) {
    return prisma.course.findUnique({ where: { id } })
  }

  createCourse(data: { title: string; description: string | null }) {
    return prisma.course.create({ data })
  }

  setPublished(id: string, published: boolean) {
    return prisma.course.update({ where: { id }, data: { published } })
  }

  listLessons(courseId: string) {
    return prisma.lesson.findMany({
      where: { courseId },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    })
  }

  async addLesson(
    courseId: string,
    data: { title: string; notes: string | null; videoUrl: string | null },
  ) {
    const last = await prisma.lesson.aggregate({ where: { courseId }, _max: { position: true } })
    return prisma.lesson.create({
      data: { ...data, courseId, position: (last._max.position ?? 0) + 1 },
    })
  }
}

export const courseRepository = new PrismaCourseRepository()
