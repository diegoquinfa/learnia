import { describe, expect, it } from 'vitest'
import { api, handleWellKnownRequest } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

describe('well-known OAuth/MCP discovery handler (T1d)', () => {
  it('serves protected-resource, authorization-server, and openid-configuration metadata with CORS, and returns 404 for unknown paths', async () => {
    const env = {
      ...createTestEnv(),
      BETTER_AUTH_URL: 'http://localhost:3100',
    }

    // 1. 401 from /api/mcp advertises resource_metadata URL
    const mcpUnauth = await api.request(
      '/api/mcp',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      },
      env,
    )
    expect(mcpUnauth.status).toBe(401)
    const wwwAuth = mcpUnauth.headers.get('www-authenticate') ?? ''
    const match = /resource_metadata="([^"]+)"/.exec(wwwAuth)
    expect(match?.[1]).toBe(
      'http://localhost:3100/.well-known/oauth-protected-resource/api/mcp',
    )

    // 2. Protected resource metadata (both path-inserted and root)
    for (const url of [
      match![1]!,
      'http://localhost:3100/.well-known/oauth-protected-resource',
    ]) {
      const res = await handleWellKnownRequest(new Request(url), env)
      expect(res.status, url).toBe(200)
      expect(res.headers.get('access-control-allow-origin')).toBe('*')
      const body = (await res.json()) as {
        resource: string
        authorization_servers: string[]
      }
      expect(body.resource).toBe('http://localhost:3100/api/mcp')
      expect(body.authorization_servers).toContain(
        'http://localhost:3100/api/auth',
      )
    }

    // 3. Authorization server metadata & OpenID configuration variants
    for (const path of [
      '/.well-known/oauth-authorization-server',
      '/.well-known/oauth-authorization-server/api/auth',
      '/.well-known/openid-configuration',
      '/.well-known/openid-configuration/api/auth',
    ]) {
      const res = await handleWellKnownRequest(
        new Request(`http://localhost:3100${path}`),
        env,
      )
      expect(res.status, path).toBe(200)
      expect(res.headers.get('access-control-allow-origin')).toBe('*')
      const body = (await res.json()) as {
        issuer: string
        authorization_endpoint: string
        token_endpoint: string
        registration_endpoint: string
      }
      expect(body.issuer).toBe('http://localhost:3100/api/auth')
      expect(body.authorization_endpoint).toBe(
        'http://localhost:3100/api/auth/oauth2/authorize',
      )
      expect(body.token_endpoint).toBe(
        'http://localhost:3100/api/auth/oauth2/token',
      )
      expect(body.registration_endpoint).toBe(
        'http://localhost:3100/api/auth/oauth2/register',
      )
    }

    // 4. CORS preflight OPTIONS on known discovery path -> 204
    const preflight = await handleWellKnownRequest(
      new Request(
        'http://localhost:3100/.well-known/oauth-protected-resource/api/mcp',
        { method: 'OPTIONS' },
      ),
      env,
    )
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-allow-origin')).toBe('*')
    expect(preflight.headers.get('access-control-allow-methods')).toContain(
      'GET',
    )

    // 5. Unknown /.well-known paths stay 404
    for (const path of [
      '/.well-known/security.txt',
      '/.well-known/oauth-protected-resource/other',
      '/.well-known/does-not-exist',
    ]) {
      const res = await handleWellKnownRequest(
        new Request(`http://localhost:3100${path}`),
        env,
      )
      expect(res.status, path).toBe(404)
    }
  })
})
