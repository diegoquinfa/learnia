import { createHash } from 'node:crypto'
import { createDb, schema } from '@learnia/db'
import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'
import { createAuth } from '../../auth/infrastructure/better-auth.factory'

function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url')
}

describe('MCP external OAuth 2.1 flow (discovery -> DCR -> PKCE -> login -> consent -> token -> /api/mcp)', () => {
  it('completes the full external MCP client flow and handles consent denial on an empty DB with trailing-slash BETTER_AUTH_URL', async () => {
    const env = {
      ...createTestEnv(),
      BETTER_AUTH_URL: 'http://localhost:3000/',
    }
    const resource = 'http://localhost:3000/api/mcp'
    const redirectUri = 'http://127.0.0.1:43210/callback'

    // 1. First-ever request on an empty DB: RFC 9728 protected resource metadata + AS metadata
    const prmRes = await createAuth(env).handler(
      new Request(
        'http://localhost:3000/.well-known/oauth-protected-resource/api/mcp',
      ),
    )
    expect(prmRes.status).toBe(200)
    const prm = (await prmRes.json()) as {
      resource: string
      authorization_servers: string[]
    }
    expect(prm.resource).toBe(resource)
    expect(prm.authorization_servers).toContain('http://localhost:3000/api/auth')

    const asMetaRes = await api.request(
      '/api/auth/.well-known/oauth-authorization-server',
      {},
      env,
    )
    expect(asMetaRes.status).toBe(200)
    const asMeta = (await asMetaRes.json()) as {
      issuer: string
      authorization_endpoint: string
      token_endpoint: string
      registration_endpoint: string
    }
    expect(asMeta.issuer).toBe('http://localhost:3000/api/auth')
    expect(asMeta.registration_endpoint).toBe(
      'http://localhost:3000/api/auth/oauth2/register',
    )

    // 2. Dynamic Client Registration (unauthenticated public PKCE client, as Claude/Gemini do)
    const registerRes = await api.request(
      '/api/auth/oauth2/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Claude Code',
          redirect_uris: [redirectUri],
          grant_types: ['authorization_code', 'refresh_token'],
          response_types: ['code'],
          token_endpoint_auth_method: 'none',
        }),
      },
      env,
    )
    expect(registerRes.status).toBe(201)
    const registered = (await registerRes.json()) as {
      client_id: string
      redirect_uris: string[]
    }
    expect(registered.client_id).toEqual(expect.any(String))
    expect(registered.redirect_uris).toEqual([redirectUri])

    // Verify oauth_client_resource link exists with no orphan clients
    const db = createDb(env.DB)
    const clients = await db.select().from(schema.oauthClient)
    const links = await db.select().from(schema.oauthClientResource)
    expect(clients).toHaveLength(1)
    expect(links).toHaveLength(1)
    expect(links[0]).toMatchObject({
      clientId: registered.client_id,
      resourceId: resource,
    })

    // 3. Authorize with PKCE while unauthenticated -> redirects to /login
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    const challenge = pkceChallenge(verifier)
    const state = 'state-approve-1'
    const authorizeParams = new URLSearchParams({
      response_type: 'code',
      client_id: registered.client_id,
      redirect_uri: redirectUri,
      scope: 'openid profile email',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state,
      resource,
    })

    const unauthAuthzRes = await api.request(
      `/api/auth/oauth2/authorize?${authorizeParams.toString()}`,
      {},
      env,
    )
    expect(unauthAuthzRes.status).toBe(302)
    const loginLocation = unauthAuthzRes.headers.get('location') ?? ''
    expect(loginLocation).toContain('/login?')
    expect(loginLocation).toContain('client_id=')

    // 4. User signs up (creates session), then hits authorize -> redirects to /consent
    const signUpRes = await api.request(
      '/api/auth/sign-up/email',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Admin',
          email: 'admin@learnia.dev',
          password: 'password-123456',
        }),
      },
      env,
    )
    expect(signUpRes.status).toBe(200)
    const sessionCookie = signUpRes.headers.get('set-cookie')!.split(';')[0]!

    const authzRes = await api.request(
      `/api/auth/oauth2/authorize?${authorizeParams.toString()}`,
      { headers: { Cookie: sessionCookie } },
      env,
    )
    expect(authzRes.status).toBe(302)
    const consentLocation = authzRes.headers.get('location') ?? ''
    expect(consentLocation).toContain('/consent?')
    const consentQuery = new URL(consentLocation, 'http://localhost:3000').search.slice(1)

    // 5. User approves consent -> redirect URL contains authorization code
    const consentRes = await api.request(
      '/api/auth/oauth2/consent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          accept: true,
          oauth_query: consentQuery,
        }),
      },
      env,
    )
    expect(consentRes.status).toBe(200)
    const consentBody = (await consentRes.json()) as {
      redirect: boolean
      url: string
    }
    expect(consentBody.redirect).toBe(true)
    const callbackUrl = new URL(consentBody.url)
    expect(`${callbackUrl.origin}${callbackUrl.pathname}`).toBe(redirectUri)
    expect(callbackUrl.searchParams.get('state')).toBe(state)
    const code = callbackUrl.searchParams.get('code')
    expect(code).toBeTruthy()

    // 6. Exchange authorization code + PKCE verifier for access token
    const tokenRes = await api.request(
      '/api/auth/oauth2/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: code!,
          redirect_uri: redirectUri,
          client_id: registered.client_id,
          code_verifier: verifier,
          resource,
        }).toString(),
      },
      env,
    )
    expect(tokenRes.status).toBe(200)
    const tokenBody = (await tokenRes.json()) as {
      access_token: string
      token_type: string
    }
    expect(tokenBody.access_token).toBeTruthy()
    expect(tokenBody.token_type.toLowerCase()).toBe('bearer')

    // 7. Call /api/mcp tools/list with the issued access token
    const mcpRes = await api.request(
      '/api/mcp',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${tokenBody.access_token}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      },
      env,
    )
    expect(mcpRes.status).toBe(200)
    const mcpText = await mcpRes.text()
    const payload = mcpText.includes('data: ')
      ? JSON.parse(
          mcpText
            .split('\n')
            .find((line) => line.startsWith('data: '))!
            .slice(6),
        )
      : JSON.parse(mcpText)
    expect(payload.result.tools).toHaveLength(15)

    // 8. Consent denial flow -> redirects back with error=access_denied and no code
    const denyState = 'state-deny-1'
    const denyParams = new URLSearchParams({
      response_type: 'code',
      client_id: registered.client_id,
      redirect_uri: redirectUri,
      scope: 'openid profile email',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state: denyState,
      resource,
      prompt: 'consent',
    })
    const denyAuthzRes = await api.request(
      `/api/auth/oauth2/authorize?${denyParams.toString()}`,
      { headers: { Cookie: sessionCookie } },
      env,
    )
    expect(denyAuthzRes.status).toBe(302)
    const denyConsentQuery = new URL(
      denyAuthzRes.headers.get('location')!,
      'http://localhost:3000',
    ).search.slice(1)

    const denyRes = await api.request(
      '/api/auth/oauth2/consent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          accept: false,
          oauth_query: denyConsentQuery,
        }),
      },
      env,
    )
    expect(denyRes.status).toBe(200)
    const denyBody = (await denyRes.json()) as { redirect: boolean; url: string }
    const denyCallback = new URL(denyBody.url)
    expect(denyCallback.searchParams.get('error')).toBe('access_denied')
    expect(denyCallback.searchParams.get('state')).toBe(denyState)
    expect(denyCallback.searchParams.get('code')).toBeNull()
  })
})
