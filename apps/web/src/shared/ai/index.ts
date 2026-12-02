import { ERROR_CODES } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { z } from 'zod'

export const PROVIDERS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'openrouter', label: 'OpenRouter' },
] as const

export function providerLabel(provider: string | null): string {
  return PROVIDERS.find(({ value }) => value === provider)?.label ?? provider ?? ''
}

/** Limits of the API. An empty key keeps the stored one, which belongs to `storedProvider`. */
export function aiKeySchema(storedProvider: string | null) {
  return z
    .object({
      provider: z.string(),
      model: z
        .string()
        .trim()
        .min(1, { error: () => m.settings_ai_error_model() })
        .max(120, { error: () => m.settings_ai_error_model() }),
      apiKey: z
        .string()
        .trim()
        .refine((key) => key === '' || (key.length >= 8 && key.length <= 512), {
          error: () => m.settings_ai_error_key(),
        })
        // Left out of the JSON body when empty.
        .transform((key) => key || undefined),
    })
    .refine(({ provider, apiKey }) => apiKey || provider === storedProvider, {
      path: ['apiKey'],
      error: () => m.settings_ai_error_key(),
    })
}

export type TutorStyle = 'socratic' | 'qa'

type AiChatBody = {
  mode: 'author' | 'tutor'
  messages: ReadonlyArray<{ role: string; content: string | undefined }>
  courseId?: string
  lessonId?: string
  tutorStyle?: TutorStyle
}

/** Post the API's flat chat body and leave the stream for useChat to read. */
export async function postAiChat(body: AiChatBody, signal: AbortSignal): Promise<Response> {
  const response = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (response.ok) return response

  const payload = (await response.json().catch(() => null)) as {
    error?: { code?: unknown }
  } | null
  const code = payload?.error?.code
  const fallback = body.mode === 'author' ? ERROR_CODES.VALIDATION_ERROR : undefined
  // useChat rebuilds errors from `message` alone, so that is where the code goes.
  throw new Error(typeof code === 'string' ? code : fallback)
}
