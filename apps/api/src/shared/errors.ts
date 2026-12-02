import { DomainError, ERROR_CODES } from '@learnia/domain'
import { resolveLocaleFromHeader, translateError } from '@learnia/i18n'
import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { AppEnv } from './types'

export function handleApiError(err: Error, c: Context<AppEnv>) {
  const locale = resolveLocaleFromHeader(c.req.header('Accept-Language'))

  if (err instanceof DomainError) {
    return c.json(
      {
        error: {
          code: err.code,
          params: err.params,
          message: translateError(err.code, err.params, locale),
        },
      },
      err.status as ContentfulStatusCode,
    )
  }

  console.error(err)
  return c.json(
    {
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: translateError(ERROR_CODES.INTERNAL_ERROR, undefined, locale),
      },
    },
    500,
  )
}
