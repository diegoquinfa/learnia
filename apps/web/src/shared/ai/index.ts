import { ERROR_CODES, type TutorFocus } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { z } from 'zod'

export const PROVIDERS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'openrouter', label: 'OpenRouter' },
] as const

/** Form-only provider: an endpoint that speaks one of `COMPATIBLE_APIS`. */
export const CUSTOM_PROVIDER = 'custom'

/** APIs a custom endpoint can speak. OpenRouter is a fixed endpoint. */
export const COMPATIBLE_APIS = PROVIDERS.filter(({ value }) => value !== 'openrouter')

export function providerLabel(provider: string | null): string {
  return PROVIDERS.find(({ value }) => value === provider)?.label ?? provider ?? ''
}

/** What the API stores: a provider, plus a base URL when it is a custom endpoint. */
export type StoredAi = { provider: string | null; baseUrl: string | null }

export type AiFormValues = {
  provider: string
  compatible: string
  baseUrl: string
  model: string
  apiKey: string
}

export function aiFormDefaults(
  stored: (StoredAi & { model: string | null }) | null,
  fallbackProvider: string,
): AiFormValues {
  const isCustom = Boolean(stored?.baseUrl)
  return {
    provider: isCustom ? CUSTOM_PROVIDER : (stored?.provider ?? fallbackProvider),
    compatible: (isCustom && stored?.provider) || 'openai',
    baseUrl: stored?.baseUrl ?? '',
    model: stored?.model ?? '',
    apiKey: '',
  }
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/** The API's rule: https, or http on this machine, no `user:password@`, up to 300 characters. */
function normalizeBaseUrl(value: string): string | null {
  const trimmed = value.trim()
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  const secure =
    url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))
  if (!secure || url.username || url.password || trimmed.length > 300) return null
  return trimmed.replace(/\/+$/, '')
}

/** The provider and base URL the form points at; null while a custom URL is invalid. */
function aiTarget(values: Pick<AiFormValues, 'provider' | 'compatible' | 'baseUrl'>) {
  if (values.provider !== CUSTOM_PROVIDER) return { provider: values.provider, baseUrl: null }
  const baseUrl = normalizeBaseUrl(values.baseUrl)
  return baseUrl ? { provider: values.compatible, baseUrl } : null
}

/** The API reuses a stored key only for the same provider and base URL. */
function keepsStoredKey(target: StoredAi, stored: StoredAi | null) {
  return stored?.provider === target.provider && stored.baseUrl === target.baseUrl
}

/** Limits of the API. An empty key keeps the stored one when provider and URL match `stored`. */
export function aiKeySchema(stored: StoredAi | null) {
  return z
    .object({
      provider: z.string(),
      compatible: z.string(),
      baseUrl: z.string(),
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
    .superRefine((values, ctx) => {
      const target = aiTarget(values)
      if (!target) {
        ctx.addIssue({ code: 'custom', path: ['baseUrl'], message: m.settings_ai_error_base_url() })
      } else if (!values.apiKey && !keepsStoredKey(target, stored)) {
        ctx.addIssue({ code: 'custom', path: ['apiKey'], message: m.settings_ai_error_key() })
      }
    })
    .transform(({ model, apiKey, ...values }) => ({ ...aiTarget(values)!, model, apiKey }))
}

/** Body for the models endpoint, or null until there is a key to list with. */
export function modelListRequest(
  values: AiFormValues,
  stored: StoredAi | null,
): { provider: string; baseUrl: string | null; apiKey?: string } | null {
  const target = aiTarget(values)
  if (!target) return null
  const apiKey = values.apiKey.trim()
  if (apiKey.length >= 8 && apiKey.length <= 512) return { ...target, apiKey }
  return !apiKey && keepsStoredKey(target, stored) ? target : null
}

export type TutorStyle = 'socratic' | 'qa'

type AiChatBody = {
  mode: 'author' | 'tutor'
  messages: ReadonlyArray<{ role: string; content: string | undefined }>
  threadId?: string
  courseId?: string
  lessonId?: string
  tutorStyle?: TutorStyle
  focus?: TutorFocus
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
