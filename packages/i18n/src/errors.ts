import type { ErrorCode, ErrorParams } from '@learnia/domain'
import * as m from './paraglide/messages.js'
import { baseLocale, type Locale } from './paraglide/runtime.js'

type ErrorTranslator = (params: ErrorParams | undefined, locale: Locale) => string

const ERROR_TRANSLATORS: Record<ErrorCode, ErrorTranslator> = {
  INTERNAL_ERROR: (_, locale) => m.error_internal({}, { locale }),
  VALIDATION_ERROR: (_, locale) => m.error_validation({}, { locale }),
  AUTH_UNAUTHORIZED: (_, locale) => m.error_auth_unauthorized({}, { locale }),
  AUTH_FORBIDDEN: (_, locale) => m.error_auth_forbidden({}, { locale }),
  AUTH_REGISTRATION_CLOSED: (_, locale) => m.error_auth_registration_closed({}, { locale }),
  INVITE_NOT_FOUND: (_, locale) => m.error_invite_not_found({}, { locale }),
  INVITE_EXPIRED: (_, locale) => m.error_invite_expired({}, { locale }),
  INVITE_REVOKED: (_, locale) => m.error_invite_revoked({}, { locale }),
  INVITE_MAX_USES_REACHED: (params, locale) =>
    m.error_invite_max_uses_reached({ maxUses: String(params?.maxUses ?? '') }, { locale }),
  INVITE_REQUIRES_NEW_ACCOUNT: (_, locale) => m.error_invite_requires_new_account({}, { locale }),
  COURSE_NOT_FOUND: (_, locale) => m.error_course_not_found({}, { locale }),
  COURSE_FORBIDDEN: (_, locale) => m.error_course_forbidden({}, { locale }),
  PROGRAM_NOT_FOUND: (_, locale) => m.error_program_not_found({}, { locale }),
  PROGRAM_FORBIDDEN: (_, locale) => m.error_program_forbidden({}, { locale }),
  LESSON_NOT_FOUND: (_, locale) => m.error_lesson_not_found({}, { locale }),
  USER_NOT_FOUND: (_, locale) => m.error_user_not_found({}, { locale }),
  MEMBER_NOT_FOUND: (_, locale) => m.error_member_not_found({}, { locale }),
  AI_NOT_CONFIGURED: (_, locale) => m.error_ai_not_configured({}, { locale }),
  AI_PROVIDER_UNREACHABLE: (_, locale) => m.error_ai_provider_unreachable({}, { locale }),
  AI_WRITER_UNAVAILABLE: (_, locale) => m.error_ai_writer_unavailable({}, { locale }),
  LESSON_DRAFT_NOT_FOUND: (_, locale) => m.error_lesson_draft_not_found({}, { locale }),
  LESSON_HAS_CONTENT: (_, locale) => m.error_lesson_has_content({}, { locale }),
  COURSE_PACKAGE_UNREADABLE: (_, locale) => m.error_course_package_unreadable({}, { locale }),
  COURSE_PACKAGE_UNSUPPORTED_VERSION: (params, locale) =>
    m.error_course_package_unsupported_version(
      { supported: String(params?.supported ?? '') },
      { locale },
    ),
  COURSE_PACKAGE_INVALID: (params, locale) =>
    m.error_course_package_invalid({ issues: String(params?.issues ?? '') }, { locale }),
  COURSE_PACKAGE_TOO_LARGE: (params, locale) =>
    m.error_course_package_too_large(
      { kilobytes: String(params?.kilobytes ?? ''), rows: String(params?.rows ?? '') },
      { locale },
    ),
  COURSE_PACKAGE_CHANGED: (_, locale) => m.error_course_package_changed({}, { locale }),
  COURSE_PACKAGE_DUPLICATE: (_, locale) => m.error_course_package_duplicate({}, { locale }),
  COURSE_PACKAGE_INSTALL_CONFLICT: (_, locale) =>
    m.error_course_package_install_conflict({}, { locale }),
  TUTOR_FOCUS_STALE: (_, locale) => m.error_tutor_focus_stale({}, { locale }),
  TUTOR_FOCUS_TOO_LONG: (_, locale) => m.error_tutor_focus_too_long({}, { locale }),
}

export function translateError(
  code: ErrorCode,
  params?: ErrorParams,
  locale: Locale = baseLocale,
): string {
  return ERROR_TRANSLATORS[code](params, locale)
}
