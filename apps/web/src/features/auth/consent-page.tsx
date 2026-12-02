import { m } from '@learnia/i18n/messages'
import { queryOptions, useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ApiError, api } from '#/shared/api/client'
import { authClient } from '#/shared/auth/auth-client'
import type { Me } from '#/shared/auth/session'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { authErrorMessage } from './auth-error'
import { AuthLayout } from './auth-layout'
import { Details } from './details'

/** Null when the client does not exist or is disabled. */
export const oauthClientQuery = (clientId: string) =>
  queryOptions({
    queryKey: ['oauth-client', clientId],
    queryFn: async () => {
      try {
        return await api.get<{ client_name?: string }>(
          `/auth/oauth2/public-client?client_id=${encodeURIComponent(clientId)}`,
        )
      } catch (error) {
        if (error instanceof ApiError && [400, 404].includes(error.status)) return null
        throw error
      }
    },
  })

const SCOPES: Record<string, () => string> = {
  openid: m.auth_consent_openid,
  profile: m.auth_consent_profile,
  email: m.auth_consent_email,
  offline_access: m.auth_consent_offline,
}

/** The MCP server has no per-tool scopes: every connection gets the whole tool set. */
function permissions(scope: string): string[] {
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

function destination(redirectUri: string): string {
  if (!URL.canParse(redirectUri)) return redirectUri
  const url = new URL(redirectUri)
  return url.host || url.protocol
}

export function ConsentPage({
  client,
  scope,
  redirectUri,
  me,
}: {
  client: { client_name?: string }
  scope: string
  redirectUri: string
  me: Me
}) {
  const answer = useMutation({
    mutationFn: async (accept: boolean) => {
      // authClient adds the signed query and follows the redirect it gets back.
      const { error } = await authClient.$fetch('/oauth2/consent', {
        method: 'POST',
        body: { accept },
      })
      if (error) throw new Error(authErrorMessage(error))
    },
  })

  return (
    <AuthLayout title={m.auth_consent_title()} intro={m.auth_consent_intro()}>
      <div className="flex flex-col gap-8">
        <Details
          rows={[
            [
              m.auth_consent_client(),
              <>
                <span className="type-heading-sm block">
                  {client.client_name?.trim() || m.auth_consent_unnamed()}
                </span>
                <span className="text-sm text-muted-foreground">
                  {m.auth_consent_name_warning()}
                </span>
              </>,
            ],
            [m.auth_consent_returns_to(), destination(redirectUri)],
          ]}
        />
        <section className="flex flex-col gap-4">
          <h2 className="label-mono text-muted-foreground">{m.auth_consent_can()}</h2>
          <ul className="flex flex-col gap-3 text-soft">
            {permissions(scope).map((text) => (
              <li key={text} className="flex gap-3">
                <span aria-hidden className="text-faint">
                  ↳
                </span>
                {text}
              </li>
            ))}
          </ul>
        </section>
        <p className="text-sm break-words text-muted-foreground">
          {m.auth_signed_in_as({ email: me.user.email })}
        </p>
        {answer.isSuccess ? (
          <p role="status">{m.auth_consent_done()}</p>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              disabled={answer.isPending}
              onClick={() => answer.mutate(false)}
            >
              {m.auth_consent_deny()}
            </Button>
            <Button
              disabled={answer.isPending}
              aria-busy={answer.isPending}
              onClick={() => answer.mutate(true)}
            >
              {m.auth_consent_allow()}
            </Button>
          </div>
        )}
        {answer.isError ? <InlineError>{answer.error.message}</InlineError> : null}
      </div>
    </AuthLayout>
  )
}

export function InvalidConsentPage() {
  return (
    <AuthLayout
      title={m.auth_consent_invalid_title()}
      intro={m.auth_consent_invalid_body()}
    >
      <Button asChild variant="outline">
        <Link to="/">{m.common_back_home()}</Link>
      </Button>
    </AuthLayout>
  )
}
