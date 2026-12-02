import { m } from '@learnia/i18n/messages'
import { useMutation } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { oauthClientQuery } from '#/features/auth/api/auth.queries'
import { AuthLayout } from '#/features/auth/components/auth-layout'
import { Details } from '#/features/auth/components/details'
import { authErrorMessage } from '#/features/auth/lib/auth-error'
import { destination, permissions } from '#/features/auth/lib/consent-text'
import { authClient } from '#/shared/auth/auth-client'
import { requireUser, type Me } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'

const text = (value: unknown) => (typeof value === 'string' ? value : '')

export const Route = createFileRoute('/consent')({
  // Every param stays: Better Auth verifies the signed query as a whole.
  validateSearch: (search: Record<string, unknown>) => search,
  beforeLoad: requireUser,
  loaderDeps: ({ search }) => ({
    clientId: search.sig ? text(search.client_id) : '',
  }),
  loader: ({ context, deps }) =>
    deps.clientId ? context.queryClient.ensureQueryData(oauthClientQuery(deps.clientId)) : null,
  head: ({ loaderData }) =>
    pageTitle(loaderData ? m.auth_consent_title() : m.auth_consent_invalid_title()),
  component: Consent,
})

function Consent() {
  const client = Route.useLoaderData()
  const search = Route.useSearch()
  const { me } = Route.useRouteContext()
  if (!client) return <InvalidConsentPage />
  return (
    <ConsentPage
      client={client}
      scope={text(search.scope)}
      redirectUri={text(search.redirect_uri)}
      me={me}
    />
  )
}

function ConsentPage({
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

function InvalidConsentPage() {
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
