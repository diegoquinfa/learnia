import { m } from '@learnia/i18n/messages'
import { z } from 'zod'

// Error functions run at validation time, so they follow the active locale.
export const nameSchema = z
  .string()
  .trim()
  .min(1, { error: () => m.auth_error_name_required() })
export const emailSchema = z.email({ error: () => m.auth_error_email_invalid() })
/** Better Auth's default limits. */
export const newPasswordSchema = z
  .string()
  .min(8, { error: () => m.auth_error_password_short() })
  .max(128, { error: () => m.auth_error_password_long() })
