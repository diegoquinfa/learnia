export const ERROR_CODES = {
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  AUTH_UNAUTHORIZED: 'AUTH_UNAUTHORIZED',
  AUTH_FORBIDDEN: 'AUTH_FORBIDDEN',
  AUTH_REGISTRATION_CLOSED: 'AUTH_REGISTRATION_CLOSED',
  INVITE_NOT_FOUND: 'INVITE_NOT_FOUND',
  INVITE_EXPIRED: 'INVITE_EXPIRED',
  INVITE_REVOKED: 'INVITE_REVOKED',
  INVITE_MAX_USES_REACHED: 'INVITE_MAX_USES_REACHED',
  INVITE_REQUIRES_NEW_ACCOUNT: 'INVITE_REQUIRES_NEW_ACCOUNT',
  COURSE_NOT_FOUND: 'COURSE_NOT_FOUND',
  COURSE_FORBIDDEN: 'COURSE_FORBIDDEN',
  PROGRAM_NOT_FOUND: 'PROGRAM_NOT_FOUND',
  PROGRAM_FORBIDDEN: 'PROGRAM_FORBIDDEN',
  LESSON_NOT_FOUND: 'LESSON_NOT_FOUND',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  MEMBER_NOT_FOUND: 'MEMBER_NOT_FOUND',
  AI_NOT_CONFIGURED: 'AI_NOT_CONFIGURED',
  AI_PROVIDER_UNREACHABLE: 'AI_PROVIDER_UNREACHABLE',
} as const

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES]

export type ErrorParams = Record<string, string | number | boolean>

export class DomainError extends Error {
  readonly code: ErrorCode
  readonly status: number
  readonly params?: ErrorParams

  constructor(code: ErrorCode, status = 400, params?: ErrorParams) {
    super(code)
    this.name = 'DomainError'
    this.code = code
    this.status = status
    this.params = params
  }
}
