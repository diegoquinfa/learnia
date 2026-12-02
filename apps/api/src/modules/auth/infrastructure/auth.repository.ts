import {
  and,
  count,
  createDb,
  eq,
  inArray,
  schema,
  type D1Binding,
} from '@learnia/db'
import type { RegistrationMode } from '@learnia/domain'

export function createAuthRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async getBootstrapStatus(): Promise<{
      requiresSetup: boolean
      registrationMode: RegistrationMode
    }> {
      const [userCountRow] = await db.select({ total: count() }).from(schema.user)
      const [settingsRow] = await db
        .select({ registrationMode: schema.instanceSettings.registrationMode })
        .from(schema.instanceSettings)
        .where(eq(schema.instanceSettings.id, 'default'))
        .limit(1)

      return {
        requiresSetup: (userCountRow?.total ?? 0) === 0,
        registrationMode: settingsRow?.registrationMode ?? 'invite_only',
      }
    },

    async getAiConfigStatus(userId: string): Promise<{
      hasUserAiConfig: boolean
      hasInstanceAiConfig: boolean
    }> {
      const [userAi] = await db
        .select({ userId: schema.userAiConfigs.userId })
        .from(schema.userAiConfigs)
        .where(eq(schema.userAiConfigs.userId, userId))
        .limit(1)
      const [instanceAi] = await db
        .select({ encryptedAiApiKey: schema.instanceSettings.encryptedAiApiKey })
        .from(schema.instanceSettings)
        .where(eq(schema.instanceSettings.id, 'default'))
        .limit(1)

      return {
        hasUserAiConfig: Boolean(userAi),
        hasInstanceAiConfig: Boolean(instanceAi?.encryptedAiApiKey),
      }
    },

    async hasEditableCourse(userId: string): Promise<boolean> {
      const [row] = await db
        .select({ courseId: schema.courseMembers.courseId })
        .from(schema.courseMembers)
        .where(
          and(
            eq(schema.courseMembers.userId, userId),
            inArray(schema.courseMembers.role, ['owner', 'editor']),
          ),
        )
        .limit(1)
      return Boolean(row)
    },

    async findActiveUserRoleById(userId: string): Promise<string | null> {
      const [row] = await db
        .select({ role: schema.user.role, banned: schema.user.banned })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .limit(1)
      if (!row || row.banned) return null
      return row.role ?? null
    },
  }
}
