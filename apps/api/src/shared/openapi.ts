import { OpenAPIHono, z } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import type { AppEnv } from './types'

export function createOpenApiApp() {
  return new OpenAPIHono<AppEnv>({
    defaultHook: (result) => {
      if (!result.success) {
        throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
      }
    },
  })
}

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
