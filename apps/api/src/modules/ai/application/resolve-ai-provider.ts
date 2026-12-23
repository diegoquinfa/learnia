import { DomainError, ERROR_CODES } from '@learnia/domain'
import { decryptSecret } from '../../../shared/crypto'
import type { ApiBindings } from '../../../shared/types'
import { createAiConfigRepository } from '../infrastructure/ai-config.repository'

export type ResolvedAiProvider = {
  source: 'user' | 'instance'
  provider: string
  /** Custom endpoint for `provider`'s API; null for the provider itself. */
  baseUrl: string | null
  model: string
  apiKey: string
}

export async function resolveAiProviderConfig(
  env: ApiBindings,
  userId: string,
): Promise<ResolvedAiProvider | null> {
  if (!env.DB) {
    throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
  }

  const repo = createAiConfigRepository(env.DB)
  const userConfig = await repo.getUserConfig(userId)
  if (userConfig) {
    if (!env.ENCRYPTION_SECRET) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const apiKey = await decryptSecret(
      userConfig.encryptedApiKey,
      env.ENCRYPTION_SECRET,
    )
    return {
      source: 'user',
      provider: userConfig.provider,
      baseUrl: userConfig.baseUrl,
      model: userConfig.model,
      apiKey,
    }
  }

  const instanceConfig = await repo.getInstanceConfig()
  if (instanceConfig) {
    if (!env.ENCRYPTION_SECRET) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const apiKey = await decryptSecret(
      instanceConfig.encryptedApiKey,
      env.ENCRYPTION_SECRET,
    )
    return {
      source: 'instance',
      provider: instanceConfig.provider,
      baseUrl: instanceConfig.baseUrl,
      model: instanceConfig.model,
      apiKey,
    }
  }

  return null
}
