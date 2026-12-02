import { adminClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'

/** The signed authorization query Better Auth put on this page for an MCP client, if any. */
export function signedOAuthQuery(search: string): string | undefined {
  const params = new URLSearchParams(search)
  const signed = new Set(params.getAll('ba_param'))
  if (!params.has('sig') || signed.size === 0) return undefined
  return new URLSearchParams(
    [...params].filter(
      ([key]) => key === 'sig' || key === 'ba_param' || signed.has(key),
    ),
  ).toString()
}

// Same job as `oauthProviderClient()` from @better-auth/oauth-provider, which apps/web does not
// depend on: every POST made from /login or /consent carries the signed query.
const oauthQueryPlugin = {
  id: 'learnia-oauth-query',
  fetchPlugins: [
    {
      id: 'learnia-oauth-query',
      name: 'learnia-oauth-query',
      hooks: {
        onRequest(context: { method?: string; body?: unknown }) {
          if (typeof window === 'undefined' || context.method !== 'POST') return
          const query = signedOAuthQuery(window.location.search)
          if (!query) return
          const body = context.body ?? '{}'
          if (typeof body !== 'string') return
          context.body = JSON.stringify({ oauth_query: query, ...JSON.parse(body) })
        },
      },
    },
  ],
}

export const authClient = createAuthClient({
  plugins: [adminClient(), oauthQueryPlugin],
})
