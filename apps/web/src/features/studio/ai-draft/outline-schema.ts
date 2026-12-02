import { m } from '@learnia/i18n/messages'
import { z } from 'zod'
import { courseSchema } from '../course/schemas'
import { titleSchema } from '../schemas'

export const outlineFormSchema = courseSchema.extend({
  modules: z
    .array(
      z.object({
        title: titleSchema,
        lessons: z.array(z.object({ title: titleSchema })),
      }),
    )
    .min(1, { error: () => m.studio_error_modules_required() }),
})
