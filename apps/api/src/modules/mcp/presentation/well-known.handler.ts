import type { ApiBindings } from '../../../shared/types'
import { createAuth } from '../../auth/infrastructure/better-auth.factory'

const WELL_KNOWN_TARGET_PATHS: Record<string, string> = {
  '/.well-known/oauth-protected-resource':
    '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-protected-resource/api/mcp':
    '/.well-known/oauth-protected-resource/api/mcp',
  '/.well-known/oauth-authorization-server':
    '/.well-known/oauth-authorization-server/api/auth',
  '/.well-known/oauth-authorization-server/api/auth':
    '/.well-known/oauth-authorization-server/api/auth',
  '/.well-known/openid-configuration':
    '/api/auth/.well-known/openid-configuration',
  '/.well-known/openid-configuration/api/auth':
    '/api/auth/.well-known/openid-configuration',
}

const WELL_KNOWN_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, MCP-Protocol-Version',
}

export async function handleWellKnownRequest(
  request: Request,
  env: ApiBindings,
): Promise<Response> {
  const url = new URL(request.url)
  const targetPath = WELL_KNOWN_TARGET_PATHS[url.pathname]
  if (!targetPath) {
    return new Response('Not Found', { status: 404 })
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: WELL_KNOWN_CORS_HEADERS,
    })
  }

  const targetUrl = new URL(url.toString())
  targetUrl.pathname = targetPath
  const targetRequest =
    targetPath === url.pathname
      ? request
      : new Request(targetUrl.toString(), {
          method: request.method,
          headers: request.headers,
        })

  const response = await createAuth(env).handler(targetRequest)
  const headers = new Headers(response.headers)
  for (const [key, value] of Object.entries(WELL_KNOWN_CORS_HEADERS)) {
    headers.set(key, value)
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}
