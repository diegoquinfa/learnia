import { asc, createDb, eq, schema, type D1Binding } from '@learnia/db'
import type { InstanceRole, RegistrationMode } from '@learnia/domain'
import { normalizeInstanceRole } from '../../auth/domain/auth.policy'

export type AdminUserRecord = {
  id: string
  name: string
  email: string
  instanceRole: InstanceRole
  banned: boolean
  createdAt: Date
}

function mapUserRow(row: {
  id: string
  name: string
  email: string
  role: string | null
  banned: boolean | null
  createdAt: Date
}): AdminUserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    instanceRole: normalizeInstanceRole(row.role),
    banned: Boolean(row.banned),
    createdAt: row.createdAt,
  }
}

export function createAdminRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async getSettings(): Promise<{ registrationMode: RegistrationMode }> {
      const [row] = await db
        .select({ registrationMode: schema.instanceSettings.registrationMode })
        .from(schema.instanceSettings)
        .where(eq(schema.instanceSettings.id, 'default'))
        .limit(1)

      return {
        registrationMode: row?.registrationMode ?? 'invite_only',
      }
    },

    async updateSettings(
      registrationMode: RegistrationMode,
      now: Date,
    ): Promise<{ registrationMode: RegistrationMode }> {
      await db
        .insert(schema.instanceSettings)
        .values({
          id: 'default',
          registrationMode,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: schema.instanceSettings.id,
          set: {
            registrationMode,
            updatedAt: now,
          },
        })

      return { registrationMode }
    },

    async listUsers(): Promise<AdminUserRecord[]> {
      const rows = await db
        .select({
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
          role: schema.user.role,
          banned: schema.user.banned,
          createdAt: schema.user.createdAt,
        })
        .from(schema.user)
        .orderBy(asc(schema.user.createdAt))

      return rows.map(mapUserRow)
    },

    async findUserById(userId: string): Promise<AdminUserRecord | null> {
      const [row] = await db
        .select({
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
          role: schema.user.role,
          banned: schema.user.banned,
          createdAt: schema.user.createdAt,
        })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .limit(1)

      return row ? mapUserRow(row) : null
    },

    async updateUser(
      userId: string,
      patch: { instanceRole?: 'creator' | 'learner'; banned?: boolean },
      now: Date,
    ): Promise<AdminUserRecord | null> {
      const updates: {
        role?: 'creator' | 'learner'
        banned?: boolean
        updatedAt: Date
      } = { updatedAt: now }
      if (patch.instanceRole !== undefined) {
        updates.role = patch.instanceRole
      }
      if (patch.banned !== undefined) {
        updates.banned = patch.banned
      }

      const [updated] = await db
        .update(schema.user)
        .set(updates)
        .where(eq(schema.user.id, userId))
        .returning({
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
          role: schema.user.role,
          banned: schema.user.banned,
          createdAt: schema.user.createdAt,
        })

      if (!updated) return null

      if (patch.banned === true) {
        await db
          .delete(schema.session)
          .where(eq(schema.session.userId, userId))
      }

      return mapUserRow(updated)
    },
  }
}
