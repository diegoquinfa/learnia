import { mcp } from '@better-auth/mcp'
import { count, createDb, eq, schema, type Database } from '@learnia/db'
import {
  DomainError,
  ERROR_CODES,
  type InstanceRole,
  type RegistrationMode,
} from '@learnia/domain'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { admin } from 'better-auth/plugins/admin'
import { adminAc, userAc } from 'better-auth/plugins/admin/access'
import { jwt } from 'better-auth/plugins/jwt'
import { openAPI } from 'better-auth/plugins/open-api'
import type { ApiBindings } from '../../../shared/types'
import { resolveNewUserRole } from '../domain/auth.policy'

export type CreateAuthOptions = {
  db?: Database
  invitedRole?: Exclude<InstanceRole, 'super_admin'>
}

const DEFAULT_BASE_URL = 'http://localhost:3000'

export function createAuth(env: ApiBindings, options?: CreateAuthOptions) {
  const db = options?.db ?? (env.DB ? createDb(env.DB) : undefined)
  if (!db) {
    throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
  }

  const baseURL = (env.BETTER_AUTH_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, '')

  return betterAuth({
    appName: 'Learnia',
    baseURL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema,
    }),
    emailAndPassword: {
      enabled: true,
    },
    plugins: [
      admin({
        defaultRole: 'learner',
        adminRoles: ['super_admin'],
        roles: {
          super_admin: adminAc,
          creator: userAc,
          learner: userAc,
        },
      }),
      jwt({
        disableSettingJwtHeader: true,
      }),
      mcp({
        loginPage: '/login',
        consentPage: '/consent',
        resource: `${baseURL}/api/mcp`,
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: 'infer',
      }),
      openAPI({
        disableDefaultReference: true,
      }),
    ],
    databaseHooks: {
      user: {
        create: {
          before: async (userData) => {
            const [userCountRow] = await db
              .select({ total: count() })
              .from(schema.user)
            const [settingsRow] = await db
              .select({ registrationMode: schema.instanceSettings.registrationMode })
              .from(schema.instanceSettings)
              .where(eq(schema.instanceSettings.id, 'default'))
              .limit(1)

            const registrationMode: RegistrationMode =
              settingsRow?.registrationMode ?? 'invite_only'

            try {
              const role = resolveNewUserRole({
                existingUserCount: userCountRow?.total ?? 0,
                registrationMode,
                invitedRole: options?.invitedRole,
              })

              return {
                data: {
                  ...userData,
                  role,
                },
              }
            } catch (error) {
              if (error instanceof DomainError) {
                throw new APIError('FORBIDDEN', {
                  code: error.code,
                  message: error.code,
                })
              }
              throw error
            }
          },
        },
      },
    },
  })
}

export type AuthInstance = ReturnType<typeof createAuth>
