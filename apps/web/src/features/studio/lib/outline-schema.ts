import { m } from '@learnia/i18n/messages'
import { MAX_OBJECTIVE } from '@learnia/domain'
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
      lessons: z.array(
        z
          .object({
            title: z.union([z.string().trim().length(0), titleSchema]),
            objective: z
              .string()
              .trim()
              .max(MAX_OBJECTIVE, { error: () => m.studio_error_too_long({ max: MAX_OBJECTIVE }) }),
          })
          .refine(({ title, objective }) => title !== '' || objective === '', {
            path: ['title'],
            error: () => m.studio_error_title_required(),
          }),
      ),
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
