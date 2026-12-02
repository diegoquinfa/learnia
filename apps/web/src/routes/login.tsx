import { createFileRoute } from '@tanstack/react-router'
import { LoginPage } from '#/features/auth/login-page'
import {
  bootstrapQuery,
  requireSignedOut,
  type SignedOutSearch,
} from '#/shared/auth/session'

export const Route = createFileRoute('/login')({
  // Every param stays: Better Auth verifies the signed OAuth query as a whole.
  validateSearch: (search: Record<string, unknown>): SignedOutSearch => search,
  beforeLoad: requireSignedOut,
  loader: ({ context }) => context.queryClient.ensureQueryData(bootstrapQuery),
  component: Login,
})

function Login() {
  const { registrationMode } = Route.useLoaderData()
  return (
    <LoginPage search={Route.useSearch()} canRegister={registrationMode === 'open'} />
  )
}
