import { ERROR_CODES, type ErrorCode } from '@learnia/domain'
import { translateError } from '@learnia/i18n'
import { m } from '@learnia/i18n/messages'
import { getLocale } from '@learnia/i18n/runtime'

/** Text for the `error` returned by any `authClient` call. */
export function authErrorMessage(error: {
  code?: string
  error?: string
  status?: number
}): string {
  if (error.status === 429) return m.auth_error_rate_limited()
  if (error.error === 'invalid_signature') return m.auth_error_oauth_expired()
  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return m.auth_error_invalid_credentials()
    case 'INVALID_PASSWORD':
      return m.auth_error_current_password()
    case 'INVALID_EMAIL':
      return m.auth_error_email_invalid()
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return m.auth_error_user_exists()
    case 'BANNED_USER':
      return m.auth_error_banned()
    case 'PASSWORD_TOO_SHORT':
      return m.auth_error_password_short()
    case 'PASSWORD_TOO_LONG':
      return m.auth_error_password_long()
  }
  const code =
    error.code && Object.hasOwn(ERROR_CODES, error.code)
      ? (error.code as ErrorCode)
      : ERROR_CODES.INTERNAL_ERROR
  return translateError(code, undefined, getLocale())
}
