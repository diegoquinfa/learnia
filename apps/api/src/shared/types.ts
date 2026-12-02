import type { D1Binding } from '@learnia/db'
import type { AuthUser } from '../modules/auth/domain/auth.policy'

export type ApiBindings = {
  DB?: D1Binding
  BETTER_AUTH_SECRET?: string
  BETTER_AUTH_URL?: string
  ENCRYPTION_SECRET?: string
}

export type AppEnv = {
  Bindings: ApiBindings
  Variables: {
    authUser: AuthUser | null
  }
}
