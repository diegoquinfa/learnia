import { DomainError, ERROR_CODES } from '@learnia/domain'
import type { z } from 'zod'

export function parseToolInput<T extends z.ZodType>(
  schema: T,
  input: unknown,
): z.output<T> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
  }
  return parsed.data
}
