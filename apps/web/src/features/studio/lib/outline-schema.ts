import { z } from 'zod'
import { COVER_COLORS } from '#/shared/ui/course-cover'
import { courseSchema } from './course-schema'
import { titleSchema } from './schemas'

/** A whole course before it exists. Lessons left blank are fine: `withoutBlanks` drops them. */
export const courseFormSchema = courseSchema.extend({
  coverColor: z.enum(COVER_COLORS),
  modules: z.array(
    z.object({
      title: titleSchema,
      lessons: z.array(z.object({ title: z.union([z.string().trim().length(0), titleSchema]) })),
    }),
  ),
})

export type CourseValues = z.infer<typeof courseFormSchema>

export const withoutBlanks = (course: CourseValues): CourseValues => ({
  ...course,
  modules: course.modules.map((mod) => ({
    ...mod,
    lessons: mod.lessons.filter((lesson) => lesson.title !== ''),
  })),
})
