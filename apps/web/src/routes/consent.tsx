import { createFileRoute } from '@tanstack/react-router'
import {
  ConsentPage,
  InvalidConsentPage,
  oauthClientQuery,
} from '#/features/auth/consent-page'
import { requireUser } from '#/shared/auth/session'

const text = (value: unknown) => (typeof value === 'string' ? value : '')

export const Route = createFileRoute('/consent')({
  // Every param stays: Better Auth verifies the signed query as a whole.
  validateSearch: (search: Record<string, unknown>) => search,
  beforeLoad: requireUser,
  loaderDeps: ({ search }) => ({
    clientId: search.sig ? text(search.client_id) : '',
  }),
  loader: ({ context, deps }) =>
    deps.clientId
      ? context.queryClient.ensureQueryData(oauthClientQuery(deps.clientId))
      : null,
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
