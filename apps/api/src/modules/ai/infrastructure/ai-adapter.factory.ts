import { DomainError, ERROR_CODES } from '@learnia/domain'
import type { AnyTextAdapter } from '@tanstack/ai'
import { createAnthropicChat } from '@tanstack/ai-anthropic'
import { createGeminiChat } from '@tanstack/ai-gemini'
import { createOpenaiChat, createOpenaiChatCompletions } from '@tanstack/ai-openai'
import { createOpenRouterText } from '@tanstack/ai-openrouter'
import type { ResolvedAiProvider } from '../application/resolve-ai-provider'

export function createAiTextAdapter(config: ResolvedAiProvider): AnyTextAdapter {
  const options = { baseURL: config.baseUrl ?? undefined }
  switch (config.provider) {
    case 'openai':
      // OpenAI-compatible servers implement Chat Completions, not the Responses API.
      return config.baseUrl
        ? createOpenaiChatCompletions(
            config.model as Parameters<typeof createOpenaiChatCompletions>[0],
            config.apiKey,
            options,
          )
        : createOpenaiChat(
            config.model as Parameters<typeof createOpenaiChat>[0],
            config.apiKey,
          )
    case 'anthropic':
      return createAnthropicChat(
        config.model as Parameters<typeof createAnthropicChat>[0],
        config.apiKey,
        options,
      )
    case 'gemini':
      return createGeminiChat(
        config.model as Parameters<typeof createGeminiChat>[0],
        config.apiKey,
        options,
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
