import { m } from '@learnia/i18n/messages'
import { z } from 'zod'

// Error functions run at validation time, so they follow the active locale.
export const titleSchema = z
  .string()
  .trim()
  .min(1, { error: () => m.studio_error_title_required() })
  .max(200, { error: () => m.studio_error_too_long({ max: 200 }) })

export const courseSchema = z.object({
  title: titleSchema,
  description: z
    .string()
    .max(2000, { error: () => m.studio_error_too_long({ max: 2000 }) }),
})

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

export const quizFormSchema = z.object({
  title: titleSchema,
  questions: z
    .array(
      z.object({
        prompt: z
          .string()
          .trim()
          .min(1, { error: () => m.studio_error_prompt_required() }),
        options: z.array(
          z
            .string()
            .trim()
            .min(1, { error: () => m.studio_error_option_required() }),
        ),
        correctIndex: z
          .number()
          .min(0, { error: () => m.studio_error_correct_required() }),
        explanation: z.string(),
      }),
    )
    .min(1, { error: () => m.studio_error_questions_required() }),
})

const wholeNumber = (max: number) =>
  z
    .string()
    .refine(
      (value) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= max,
      { error: () => m.studio_error_number_range({ min: 1, max }) },
    )

export const inviteFormSchema = z.object({
  role: z.enum(['student', 'editor']),
  canInvite: z.boolean(),
  maxUses: wholeNumber(1000),
  expiresInHours: z.string(),
})
