import { m } from '@learnia/i18n/messages'
import { z } from 'zod'
import { titleSchema } from '../schemas'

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
