const GO_ROOT = 'https://opencode.ai/inference/go'

export const OPENCODE_GO_MODELS_URL = `${GO_ROOT}/v1/models`

export function isOpenCodeGo(provider: string, baseUrl: string | null) {
  return provider === 'openai' && baseUrl === `${GO_ROOT}/openai/v1`
}

/** Scope the upstream session to the authenticated conversation without exposing internal IDs. */
export async function openCodeGoSessionId(
  userId: string,
  threadId: string,
  scope: readonly (string | undefined)[],
) {
  const bytes = new TextEncoder().encode(JSON.stringify([userId, threadId, ...scope]))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return `learnia-${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}
