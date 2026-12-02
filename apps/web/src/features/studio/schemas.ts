import { m } from '@learnia/i18n/messages'
import { z } from 'zod'

// Error functions run at validation time, so they follow the active locale.
export const titleSchema = z
  .string()
  .trim()
  .min(1, { error: () => m.studio_error_title_required() })
  .max(200, { error: () => m.studio_error_too_long({ max: 200 }) })
