import { ERROR_CODES, type ErrorCode } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { describe, expect, it } from 'vitest'
import { authErrorMessage } from './auth-error'
import { destination, permissions } from './consent-text'
import { isUnusableCode, unusableText } from './invite-state'

describe('invite states', () => {
  it.each<[ErrorCode, string]>([
    [ERROR_CODES.INVITE_NOT_FOUND, m.auth_invite_not_found_title()],
    [ERROR_CODES.INVITE_EXPIRED, m.auth_invite_expired_title()],
    [ERROR_CODES.INVITE_REVOKED, m.auth_invite_revoked_title()],
    [ERROR_CODES.INVITE_MAX_USES_REACHED, m.auth_invite_used_title()],
  ])('explains %s', (code, title) => {
    expect(isUnusableCode(code)).toBe(true)
    expect(unusableText(code, false)[0]).toBe(title)
  })

  it('keeps failures that say nothing about the link as errors', () => {
    expect(isUnusableCode(ERROR_CODES.INTERNAL_ERROR)).toBe(false)
    expect(isUnusableCode(ERROR_CODES.VALIDATION_ERROR)).toBe(false)
  })

  it('tells only signed-in visitors that a used invite may be theirs', () => {
    const code = ERROR_CODES.INVITE_MAX_USES_REACHED
    expect(unusableText(code, true)[1]).toBe(m.auth_invite_used_signed_in())
    expect(unusableText(code, false)[1]).toBe(m.auth_invite_ask_new())
  })
})

describe('consent permissions', () => {
  const always = [m.auth_consent_read(), m.auth_consent_learn(), m.auth_consent_author()]

  it('lists the full tool access even when no scope is requested', () => {
    expect(permissions('')).toEqual(always)
  })

  it('translates known scopes in order', () => {
    expect(permissions('openid  offline_access')).toEqual([
      ...always,
      m.auth_consent_openid(),
      m.auth_consent_offline(),
    ])
  })

  it('discloses unknown scopes once and never prints their raw name', () => {
    expect(permissions('admin:all constructor')).toEqual([
      ...always,
      m.auth_consent_other(),
    ])
  })

  it.each([
    ['https://claude.ai/api/callback?x=1', 'claude.ai'],
    ['https://claude.ai@evil.test/cb', 'evil.test'],
    ['http://127.0.0.1:39999/cb', '127.0.0.1:39999'],
    ['cursor://anysphere/cb', 'anysphere'],
    ['com.example.app:/cb', 'com.example.app:'],
    ['', ''],
  ])('shows where %s really goes', (uri, shown) => {
    expect(destination(uri)).toBe(shown)
  })
})

describe('auth errors', () => {
  it.each([
    [{ code: 'INVALID_EMAIL_OR_PASSWORD' }, m.auth_error_invalid_credentials()],
    [{ code: 'INVALID_PASSWORD' }, m.auth_error_current_password()],
    [{ code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' }, m.auth_error_user_exists()],
    [{ code: 'BANNED_USER', status: 403 }, m.auth_error_banned()],
    [{ code: 'ANYTHING', status: 429 }, m.auth_error_rate_limited()],
    [{ error: 'invalid_signature', status: 400 }, m.auth_error_oauth_expired()],
    [{ code: 'AUTH_REGISTRATION_CLOSED' }, m.error_auth_registration_closed()],
    [{ code: 'toString' }, m.error_internal()],
    [{}, m.error_internal()],
  ])('translates %j', (error, text) => {
    expect(authErrorMessage(error)).toBe(text)
  })
})
