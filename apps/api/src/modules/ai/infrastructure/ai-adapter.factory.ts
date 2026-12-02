import { DomainError, ERROR_CODES } from '@learnia/domain'
import type { AnyTextAdapter } from '@tanstack/ai'
import { createAnthropicChat } from '@tanstack/ai-anthropic'
import { createGeminiChat } from '@tanstack/ai-gemini'
import { createOpenaiChat } from '@tanstack/ai-openai'
import { createOpenRouterText } from '@tanstack/ai-openrouter'
import type { ResolvedAiProvider } from '../application/resolve-ai-provider'

export function createAiTextAdapter(config: ResolvedAiProvider): AnyTextAdapter {
  switch (config.provider) {
    case 'openai':
      return createOpenaiChat(
        config.model as Parameters<typeof createOpenaiChat>[0],
        config.apiKey,
      )
    case 'anthropic':
      return createAnthropicChat(
        config.model as Parameters<typeof createAnthropicChat>[0],
        config.apiKey,
      )
    case 'gemini':
      return createGeminiChat(
        config.model as Parameters<typeof createGeminiChat>[0],
        config.apiKey,
      )
    case 'openrouter':
      return createOpenRouterText(
        config.model as Parameters<typeof createOpenRouterText>[0],
        config.apiKey,
      )
    default:
      throw new DomainError(ERROR_CODES.AI_NOT_CONFIGURED, 400)
  }
}
