import { z } from '@hono/zod-openapi'

export const apiErrorSchema = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
      params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
    }),
  })
  .openapi('ApiError')

export function jsonContent<T extends z.ZodType>(
  schema: T,
  description: string,
) {
  return {
    description,
    content: {
      'application/json': {
        schema,
      },
    },
  } as const
}
