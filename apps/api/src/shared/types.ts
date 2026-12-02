import type { D1Binding } from '@learnia/db'

export type ApiBindings = {
  DB?: D1Binding
  BETTER_AUTH_SECRET?: string
  BETTER_AUTH_URL?: string
  ENCRYPTION_SECRET?: string
}

export type AppEnv = {
  Bindings: ApiBindings
}
