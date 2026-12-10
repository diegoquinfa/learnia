import { z } from '@hono/zod-openapi'

export const aiProviderSchema = z.enum([
  'openai',
  'anthropic',
  'gemini',
  'openrouter',
])

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/** A custom endpoint: https, or http on this machine for local development. */
export const baseUrlSchema = z
  .url({ protocol: /^https?$/ })
  .max(300)
  .refine((value) => {
    const url = new URL(value)
    return url.protocol === 'https:' || LOCAL_HOSTS.has(url.hostname)
  })
  .transform((value) => value.replace(/\/+$/, ''))

export const upsertAiConfigBodySchema = z
  .object({
    provider: aiProviderSchema,
    baseUrl: baseUrlSchema.nullish(),
    model: z.string().trim().min(1).max(120),
    apiKey: z.string().trim().min(8).max(512).optional(),
  })
  // OpenRouter is a fixed endpoint; custom endpoints speak the OpenAI, Anthropic, or Gemini API.
  .refine(({ provider, baseUrl }) => !(baseUrl && provider === 'openrouter'), {
    path: ['baseUrl'],
  })
  .openapi('UpsertAiConfigInput')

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
