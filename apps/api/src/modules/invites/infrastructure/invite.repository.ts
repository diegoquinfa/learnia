import {
  and,
  createDb,
  desc,
  eq,
  gt,
  isNull,
  lt,
  schema,
  sql,
  type D1Binding,
} from '@learnia/db'
import type { CourseMembership, InviteRecord } from '../domain/invite.policy'

export type InviteWithCourse = InviteRecord & {
  courseTitle: string | null
}

export function createInviteRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async courseExists(courseId: string): Promise<boolean> {
      const [row] = await db
        .select({ id: schema.courses.id })
        .from(schema.courses)
        .where(eq(schema.courses.id, courseId))
        .limit(1)
      return Boolean(row)
    },

    async getCourseMembership(
      courseId: string,
      userId: string,
    ): Promise<CourseMembership | null> {
      const [row] = await db
        .select()
        .from(schema.courseMembers)
        .where(
          and(
            eq(schema.courseMembers.courseId, courseId),
            eq(schema.courseMembers.userId, userId),
          ),
        )
        .limit(1)
      return row ?? null
    },

    async create(record: InviteRecord): Promise<InviteRecord> {
      await db.insert(schema.invites).values(record)
      return record
    },

    async findById(id: string): Promise<InviteRecord | null> {
      const [row] = await db
        .select()
        .from(schema.invites)
        .where(eq(schema.invites.id, id))
        .limit(1)
      return row ?? null
    },

    async findByTokenHash(tokenHash: string): Promise<InviteWithCourse | null> {
      const [row] = await db
        .select({
          invite: schema.invites,
          courseTitle: schema.courses.title,
        })
        .from(schema.invites)
        .leftJoin(schema.courses, eq(schema.invites.courseId, schema.courses.id))
        .where(eq(schema.invites.tokenHash, tokenHash))
        .limit(1)

      if (!row) return null
      return {
        ...row.invite,
        courseTitle: row.courseTitle ?? null,
      }
    },

    async list(courseId?: string): Promise<InviteRecord[]> {
      if (courseId) {
        return db
          .select()
          .from(schema.invites)
          .where(eq(schema.invites.courseId, courseId))
          .orderBy(desc(schema.invites.createdAt))
      }
      return db
        .select()
        .from(schema.invites)
        .where(isNull(schema.invites.courseId))
        .orderBy(desc(schema.invites.createdAt))
    },

    async revoke(id: string, revokedAt: Date): Promise<InviteRecord | null> {
      const [updated] = await db
        .update(schema.invites)
        .set({ revokedAt })
        .where(eq(schema.invites.id, id))
        .returning()
      return updated ?? null
    },

    async consumeAndEnroll(params: {
      invite: InviteRecord
      userId: string
      now: Date
    }): Promise<boolean> {
      const updated = await db
        .update(schema.invites)
        .set({
          usesCount: sql`${schema.invites.usesCount} + 1`,
        })
        .where(
          and(
            eq(schema.invites.id, params.invite.id),
            isNull(schema.invites.revokedAt),
            gt(schema.invites.expiresAt, params.now),
            lt(schema.invites.usesCount, schema.invites.maxUses),
          ),
        )
        .returning({ id: schema.invites.id })

      if (updated.length === 0) {
        return false
      }

      if (params.invite.courseId) {
        await db
          .insert(schema.courseMembers)
          .values({
            courseId: params.invite.courseId,
            userId: params.userId,
            role: params.invite.courseRole ?? 'student',
            canInvite: params.invite.canInvite,
            joinedAt: params.now,
          })
          .onConflictDoNothing()
      }

      return true
    },
  }
}
