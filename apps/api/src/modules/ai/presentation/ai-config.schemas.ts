import { z } from '@hono/zod-openapi'

export const aiProviderSchema = z.enum([
  'openai',
  'anthropic',
  'gemini',
  'openrouter',
])

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * A custom endpoint: https, or http on this machine for local development.
 * No `user:password@`, since the URL is stored and shown in clear text.
 */
export const baseUrlSchema = z
  .url({ protocol: /^https?$/ })
  .max(300)
  .refine((value) => {
    const url = new URL(value)
    return (
      (url.protocol === 'https:' || LOCAL_HOSTS.has(url.hostname)) &&
      !url.username &&
      !url.password
    )
  })
  .transform((value) => value.replace(/\/+$/, ''))

const apiKeySchema = z.string().trim().min(8).max(512)

// OpenRouter is a fixed endpoint; custom endpoints speak the OpenAI, Anthropic, or Gemini API.
const noOpenRouterBaseUrl = ({
  provider,
  baseUrl,
}: {
  provider: string
  baseUrl?: string | null
}) => !(baseUrl && provider === 'openrouter')

export const upsertAiConfigBodySchema = z
  .object({
    provider: aiProviderSchema,
    baseUrl: baseUrlSchema.nullish(),
    model: z.string().trim().min(1).max(120),
    apiKey: apiKeySchema.optional(),
  })
  .refine(noOpenRouterBaseUrl, { path: ['baseUrl'] })
  .openapi('UpsertAiConfigInput')

export const listAiModelsBodySchema = z
  .object({
    provider: aiProviderSchema,
    baseUrl: baseUrlSchema.nullish(),
    /** Omit to use the stored key of the same provider and base URL. */
    apiKey: apiKeySchema.optional(),
  })
  .refine(noOpenRouterBaseUrl, { path: ['baseUrl'] })
  .openapi('ListAiModelsInput')

export const aiModelsResponseSchema = z
  .object({ models: z.array(z.string()) })
  .openapi('AiModelsResponse')

export const effectiveAiConfigResponseSchema = z
  .object({
    configured: z.boolean(),
    source: z.enum(['user', 'instance', 'none']),
    provider: z.string().nullable(),
    baseUrl: z.string().nullable(),
    model: z.string().nullable(),
    hasUserConfig: z.boolean(),
    hasInstanceConfig: z.boolean(),
  })
  .openapi('EffectiveAiConfigResponse')

export const instanceAiConfigResponseSchema = z
  .object({
    configured: z.boolean(),
    provider: z.string().nullable(),
    baseUrl: z.string().nullable(),
    model: z.string().nullable(),
    updatedAt: z.string().nullable(),
  })
  .openapi('InstanceAiConfigResponse')
