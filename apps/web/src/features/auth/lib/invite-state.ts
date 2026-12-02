import { ERROR_CODES, type ErrorCode } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'

const UNUSABLE: ErrorCode[] = [
  ERROR_CODES.INVITE_NOT_FOUND,
  ERROR_CODES.INVITE_EXPIRED,
  ERROR_CODES.INVITE_REVOKED,
  ERROR_CODES.INVITE_MAX_USES_REACHED,
]

/** Codes that mean the link itself no longer works. */
export function isUnusableCode(code: ErrorCode): boolean {
  return UNUSABLE.includes(code)
}

export function unusableText(code: ErrorCode, signedIn: boolean): [title: string, body: string] {
  switch (code) {
    case ERROR_CODES.INVITE_EXPIRED:
      return [m.auth_invite_expired_title(), m.auth_invite_ask_new()]
    case ERROR_CODES.INVITE_REVOKED:
      return [m.auth_invite_revoked_title(), m.auth_invite_ask_new()]
    case ERROR_CODES.INVITE_MAX_USES_REACHED:
      return [
        m.auth_invite_used_title(),
        signedIn ? m.auth_invite_used_signed_in() : m.auth_invite_ask_new(),
      ]
    default:
      return [m.auth_invite_not_found_title(), m.auth_invite_not_found_body()]
  }
}
