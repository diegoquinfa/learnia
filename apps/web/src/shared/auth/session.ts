import type {
  InstanceRole,
  RegistrationMode,
  UserCapabilities,
} from '@learnia/domain'
import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'
import { ApiError, api } from '../api/client'
import { safeRedirect } from '../lib/safe-redirect'

export type Me = {
  user: {
    id: string
    email: string
    name: string
    image: string | null
    instanceRole: InstanceRole
  }
  capabilities: UserCapabilities
}

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: () => api.get<Me>('/me'),
})

export const bootstrapQuery = queryOptions({
  queryKey: ['bootstrap-status'],
  queryFn: () =>
    api.get<{ requiresSetup: boolean; registrationMode: RegistrationMode }>(
      '/auth/bootstrap-status',
    ),
  staleTime: 0,
})

export function canAccessStudio({ capabilities }: Me): boolean {
  return capabilities.canAccessStudio
}

type GuardArgs = {
  context: { queryClient: QueryClient }
  location: { href: string }
}

/** The signed-in user, or null when there is no session. */
export async function loadMe(queryClient: QueryClient): Promise<Me | null> {
  try {
    return await queryClient.ensureQueryData(meQuery)
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

/** `beforeLoad` for `/setup` and `/login`: sends each visitor to the one that applies. */
export async function requireBootstrap(
  queryClient: QueryClient,
  page: 'setup' | 'login',
) {
  const { requiresSetup } = await queryClient.fetchQuery(bootstrapQuery)
  if (requiresSetup && page !== 'setup') throw redirect({ to: '/setup' })
  if (!requiresSetup && page === 'setup') throw redirect({ to: '/' })
}

export type SignedOutSearch = { redirect?: string; sig?: string }

/** `beforeLoad` for `/login` and `/register`. */
export async function requireSignedOut({
  context,
  search,
}: {
  context: { queryClient: QueryClient }
  search: SignedOutSearch
}) {
  await requireBootstrap(context.queryClient, 'login')
  // With an OAuth query the client may ask for a new login, so the form always shows.
  if (!search.sig && (await loadMe(context.queryClient))) {
    throw redirect({ href: safeRedirect(search.redirect) })
  }
}

/** `beforeLoad` for pages that need a session. Adds `me` to the route context. */
export async function requireUser({ context, location }: GuardArgs) {
  const me = await loadMe(context.queryClient)
  if (me) return { me }
  await requireBootstrap(context.queryClient, 'login')
  throw redirect({ to: '/login', search: { redirect: location.href } })
}

export function requireStudio({ context }: { context: { me: Me } }) {
  if (!canAccessStudio(context.me)) throw redirect({ to: '/' })
}

export function requireAdmin({ context }: { context: { me: Me } }) {
  if (!context.me.capabilities.canManageInstance) throw redirect({ to: '/' })
}
