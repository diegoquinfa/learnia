import { z } from '@hono/zod-openapi'

export const aiProviderSchema = z.enum([
  'openai',
  'anthropic',
  'gemini',
  'openrouter',
])

export const upsertAiConfigBodySchema = z
  .object({
    provider: aiProviderSchema,
    model: z.string().trim().min(1).max(120),
    apiKey: z.string().trim().min(8).max(512).optional(),
  })
  .openapi('UpsertAiConfigInput')

export const effectiveAiConfigResponseSchema = z
  .object({
    configured: z.boolean(),
    source: z.enum(['user', 'instance', 'none']),
    provider: z.string().nullable(),
    model: z.string().nullable(),
    hasUserConfig: z.boolean(),
    hasInstanceConfig: z.boolean(),
  })
  .openapi('EffectiveAiConfigResponse')

export const instanceAiConfigResponseSchema = z
  .object({
    configured: z.boolean(),
    provider: z.string().nullable(),
    model: z.string().nullable(),
    updatedAt: z.string().nullable(),
  })
  .openapi('InstanceAiConfigResponse')
