import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { RegisterPage, RegistrationClosedPage } from '#/features/auth/register-page'
import {
  bootstrapQuery,
  requireSignedOut,
  type SignedOutSearch,
} from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/register')({
  // Every param stays: Better Auth verifies the signed OAuth query as a whole.
  validateSearch: (search: Record<string, unknown>): SignedOutSearch => search,
  beforeLoad: requireSignedOut,
  loader: ({ context }) => context.queryClient.ensureQueryData(bootstrapQuery),
  head: ({ loaderData }) =>
    pageTitle(
      loaderData?.registrationMode === 'open'
        ? m.auth_register_title()
        : m.auth_register_closed_title(),
    ),
  component: Register,
})

function Register() {
  const { registrationMode } = Route.useLoaderData()
  const search = Route.useSearch()
  return registrationMode === 'open' ? (
    <RegisterPage search={search} />
  ) : (
    <RegistrationClosedPage search={search} />
  )
}
