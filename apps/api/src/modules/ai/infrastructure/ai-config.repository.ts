import { createDb, eq, schema, type D1Binding } from '@learnia/db'

export type StoredAiConfig = {
  provider: string
  baseUrl: string | null
  model: string
  encryptedApiKey: string
  updatedAt: Date
}

type AiConfigInput = {
  provider: string
  baseUrl: string | null
  model: string
  encryptedApiKey: string
  now: Date
}

export function createAiConfigRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async getUserConfig(userId: string): Promise<StoredAiConfig | null> {
      const [row] = await db
        .select()
        .from(schema.userAiConfigs)
        .where(eq(schema.userAiConfigs.userId, userId))
        .limit(1)
      if (!row) return null
      return {
        provider: row.provider,
        baseUrl: row.baseUrl,
        model: row.model,
        encryptedApiKey: row.encryptedApiKey,
        updatedAt: row.updatedAt,
      }
    },

    async upsertUserConfig(params: AiConfigInput & { userId: string }) {
      await db
        .insert(schema.userAiConfigs)
        .values({
          userId: params.userId,
          provider: params.provider,
          baseUrl: params.baseUrl,
          model: params.model,
          encryptedApiKey: params.encryptedApiKey,
          updatedAt: params.now,
        })
        .onConflictDoUpdate({
          target: schema.userAiConfigs.userId,
          set: {
            provider: params.provider,
            baseUrl: params.baseUrl,
            model: params.model,
            encryptedApiKey: params.encryptedApiKey,
            updatedAt: params.now,
          },
        })
    },

    async deleteUserConfig(userId: string): Promise<void> {
      await db
        .delete(schema.userAiConfigs)
        .where(eq(schema.userAiConfigs.userId, userId))
    },

    async getInstanceConfig(): Promise<StoredAiConfig | null> {
      const [row] = await db
        .select()
        .from(schema.instanceSettings)
        .where(eq(schema.instanceSettings.id, 'default'))
        .limit(1)
      if (!row?.aiProvider || !row.aiModel || !row.encryptedAiApiKey) {
        return null
      }
      return {
        provider: row.aiProvider,
        baseUrl: row.aiBaseUrl,
        model: row.aiModel,
        encryptedApiKey: row.encryptedAiApiKey,
        updatedAt: row.updatedAt,
      }
    },

    async upsertInstanceConfig(params: AiConfigInput) {
      await db
        .insert(schema.instanceSettings)
        .values({
          id: 'default',
          registrationMode: 'invite_only',
          aiProvider: params.provider,
          aiBaseUrl: params.baseUrl,
          aiModel: params.model,
          encryptedAiApiKey: params.encryptedApiKey,
          updatedAt: params.now,
        })
        .onConflictDoUpdate({
          target: schema.instanceSettings.id,
          set: {
            aiProvider: params.provider,
            aiBaseUrl: params.baseUrl,
            aiModel: params.model,
            encryptedAiApiKey: params.encryptedApiKey,
            updatedAt: params.now,
          },
        })
    },

    async clearInstanceConfig(now: Date): Promise<void> {
      await db
        .update(schema.instanceSettings)
        .set({
          aiProvider: null,
          aiBaseUrl: null,
          aiModel: null,
          encryptedAiApiKey: null,
          updatedAt: now,
        })
        .where(eq(schema.instanceSettings.id, 'default'))
    },
  }
}
