import { createFileRoute, redirect } from '@tanstack/react-router'
import { LoginPage } from '#/features/auth/login-page'
import { loadMe, requireBootstrap } from '#/shared/auth/session'
import { safeRedirect } from '#/shared/lib/safe-redirect'

export const Route = createFileRoute('/login')({
  // Every param stays: Better Auth verifies the signed OAuth query as a whole.
  validateSearch: (search: Record<string, unknown>): {
    redirect?: string
    sig?: string
  } => search,
  beforeLoad: async ({ context, search }) => {
    await requireBootstrap(context.queryClient, 'login')
    // With an OAuth query the client may ask for a new login, so the form always shows.
    if (!search.sig && (await loadMe(context.queryClient))) {
      throw redirect({ href: safeRedirect(search.redirect) })
    }
  },
  component: Login,
})

function Login() {
  const search = Route.useSearch()
  return <LoginPage redirectTo={search.redirect} isOAuth={Boolean(search.sig)} />
}
