import { QueryClient } from '@tanstack/react-query'
import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import { routeTree } from './routeTree.gen'
import { ApiError } from './shared/api/client'
import { followApiErrorStatus } from './shared/api/ssr-status'
import { ErrorPage, NotFoundPage, PendingPage } from './shared/layout/status-pages'
import { parseSearch, stringifySearch } from './shared/lib/search-params'

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (count, error) =>
          !(error instanceof ApiError && error.status < 500) && count < 2,
      },
      // Offline, fail now: a paused mutation would run later, even after the user cancelled.
      mutations: { networkMode: 'always' },
    },
  })

  const router = createTanStackRouter({
    routeTree,
    context: { queryClient },
    parseSearch,
    stringifySearch,
    // Runs on the server between the loaders and the response.
    dehydrate: (): Record<string, never> => {
      followApiErrorStatus(router)
      return {}
    },
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: PendingPage,
    defaultErrorComponent: ErrorPage,
    defaultNotFoundComponent: NotFoundPage,
  })
  setupRouterSsrQueryIntegration({ router, queryClient })
  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
  interface StaticDataRouteOption {
    /** Reading mode: the shell recedes (rail collapsed to icons). */
    reading?: boolean
  }
}
