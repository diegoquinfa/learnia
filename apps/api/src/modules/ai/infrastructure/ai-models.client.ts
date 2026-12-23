import { DomainError, ERROR_CODES } from '@learnia/domain'
import { isOpenCodeGo, OPENCODE_GO_MODELS_URL } from './opencode-go'

type ModelSource = { provider: string; baseUrl: string | null; apiKey: string }

type Listing = {
  url: string
  headers: Record<string, string>
  ids: (body: any) => string[]
}

const dataIds = (body: any) => (body.data ?? []).map((model: any) => model.id)

function listingFor({ provider, baseUrl, apiKey }: ModelSource): Listing {
  const bearer = { authorization: `Bearer ${apiKey}` }
  switch (provider) {
    case 'openai':
      return {
        url: isOpenCodeGo(provider, baseUrl)
          ? OPENCODE_GO_MODELS_URL
          : `${baseUrl ?? 'https://api.openai.com/v1'}/models`,
        headers: bearer,
        ids: dataIds,
      }
    case 'anthropic':
      return {
        url: `${baseUrl ?? 'https://api.anthropic.com'}/v1/models?limit=1000`,
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        ids: dataIds,
      }
    case 'gemini':
      return {
        url: `${baseUrl ?? 'https://generativelanguage.googleapis.com'}/v1beta/models?pageSize=1000`,
        headers: { 'x-goog-api-key': apiKey },
        // Only chat models; the list also holds embedding and image models.
        ids: (body) =>
          (body.models ?? [])
            .filter((model: any) =>
              model.supportedGenerationMethods?.includes('generateContent'),
            )
            .map((model: any) => String(model.name).replace(/^models\//, '')),
      }
    case 'openrouter':
      return { url: 'https://openrouter.ai/api/v1/models', headers: bearer, ids: dataIds }
    default:
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
  }
}

/** Ask the provider which models this key can use, sorted by ID. */
export async function listProviderModels(source: ModelSource): Promise<string[]> {
  const listing = listingFor(source)
  try {
    const response = await fetch(listing.url, {
      headers: listing.headers,
      ...(listing.url === OPENCODE_GO_MODELS_URL ? { redirect: 'manual' } : {}),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const ids: unknown[] = listing.ids(await response.json())
    return [...new Set(ids.filter((id): id is string => typeof id === 'string'))].toSorted()
  } catch {
    throw new DomainError(ERROR_CODES.AI_PROVIDER_UNREACHABLE, 502)
  }
}
