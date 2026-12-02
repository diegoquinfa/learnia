import { m } from '@learnia/i18n/messages'
import { z } from 'zod'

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
