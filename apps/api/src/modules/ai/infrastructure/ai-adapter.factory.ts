import { DomainError, ERROR_CODES } from '@learnia/domain'
import type { AnyTextAdapter } from '@tanstack/ai'
import { createAnthropicChat } from '@tanstack/ai-anthropic'
import { createGeminiChat } from '@tanstack/ai-gemini'
import { createOpenaiChat, createOpenaiChatCompletions } from '@tanstack/ai-openai'
import { createOpenRouterText } from '@tanstack/ai-openrouter'
import type { ResolvedAiProvider } from '../application/resolve-ai-provider'
import { isOpenCodeGo } from './opencode-go'

export function createAiTextAdapter(
  config: ResolvedAiProvider,
  goSessionId?: string,
): AnyTextAdapter {
  const options = { baseURL: config.baseUrl ?? undefined }
  switch (config.provider) {
    case 'openai':
      // OpenAI-compatible servers implement Chat Completions, not the Responses API.
      return config.baseUrl
        ? createOpenaiChatCompletions(
            config.model as Parameters<typeof createOpenaiChatCompletions>[0],
            config.apiKey,
            isOpenCodeGo(config.provider, config.baseUrl) && goSessionId
              ? {
                  ...options,
                  defaultHeaders: {
                    'x-opencode-session': goSessionId,
                    'user-agent': 'Learnia/1.0',
                  },
                  // Workers supports manual redirects, but not redirect: 'error'.
                  fetchOptions: { redirect: 'manual' },
                }
              : options,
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
