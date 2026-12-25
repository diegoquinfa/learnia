import type { CourseValues } from './outline-schema'

type Client = {
  post: <T>(path: `/${string}`, body?: unknown) => Promise<T>
  delete: <T>(path: `/${string}`) => Promise<T>
}

/** Creates a course with its outline, if it has one. If any step fails, the half-made course is deleted and the draft stays. */
export async function saveOutline(
  client: Client,
  outline: CourseValues,
  brief = '',
): Promise<string> {
  const create = (path: `/${string}`, body: unknown) => client.post<{ id: string }>(path, body)

  const course = await create('/courses', {
    title: outline.title,
    description: outline.description,
    coverColor: outline.coverColor,
    brief,
  })
  try {
    for (const [position, mod] of outline.modules.entries()) {
      const saved = await create(`/courses/${course.id}/modules`, {
        title: mod.title,
        position,
      })
      for (const [index, lesson] of mod.lessons.entries()) {
        await create(`/courses/${course.id}/modules/${saved.id}/lessons`, {
          title: lesson.title,
          objective: lesson.objective,
          position: index,
        })
      }
    }
  } catch (error) {
    await client.delete(`/courses/${course.id}`).catch(() => {})
    throw error
  }
  return course.id
}
