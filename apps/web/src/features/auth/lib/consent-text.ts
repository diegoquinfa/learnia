import { m } from '@learnia/i18n/messages'

const SCOPES: Record<string, () => string> = {
  openid: m.auth_consent_openid,
  profile: m.auth_consent_profile,
  email: m.auth_consent_email,
  offline_access: m.auth_consent_offline,
}

/** The MCP server has no per-tool scopes: every connection gets the whole tool set. */
export function permissions(scope: string): string[] {
  const scopes = scope.split(' ').filter(Boolean)
  return [
    m.auth_consent_read(),
    m.auth_consent_learn(),
    m.auth_consent_author(),
    ...new Set(
      scopes.map((name) =>
        Object.hasOwn(SCOPES, name) ? SCOPES[name]!() : m.auth_consent_other(),
      ),
    ),
  ]
}

export function destination(redirectUri: string): string {
  if (!URL.canParse(redirectUri)) return redirectUri
  const url = new URL(redirectUri)
  return url.host || url.protocol
}
