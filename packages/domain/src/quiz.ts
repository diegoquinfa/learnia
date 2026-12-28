import { z } from 'zod'

export const MAX_QUIZ_QUESTIONS = 50

/** A question as its author writes it. */
export const quizQuestionSchema = z
  .object({
    prompt: z.string().trim().min(1),
    options: z.array(z.string().trim().min(1)).min(2).max(6),
    correctIndex: z.number().int().min(0),
    explanation: z.string().default(''),
  })
  .refine((question) => question.correctIndex < question.options.length, {
    message: 'correctIndex must reference an existing option',
    path: ['correctIndex'],
  })
