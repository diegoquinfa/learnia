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
  programTitle: string | null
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
          programTitle: sql<string | null>`${schema.programs.title}`.as('program_title'),
        })
        .from(schema.invites)
        .leftJoin(schema.courses, eq(schema.invites.courseId, schema.courses.id))
        .leftJoin(schema.programs, eq(schema.invites.programId, schema.programs.id))
        .where(eq(schema.invites.tokenHash, tokenHash))
        .limit(1)

      if (!row) return null
      return {
        ...row.invite,
        courseTitle: row.courseTitle ?? null,
        programTitle: row.programTitle ?? null,
      }
    },

    /** Without a target, lists instance invites. */
    async list(target: {
      courseId?: string
      programId?: string
    }): Promise<InviteRecord[]> {
      const { courseId, programId } = target
      return db
        .select()
        .from(schema.invites)
        .where(
          courseId
            ? eq(schema.invites.courseId, courseId)
            : programId
              ? eq(schema.invites.programId, programId)
              : and(isNull(schema.invites.courseId), isNull(schema.invites.programId)),
        )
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

    async reserveUse(inviteId: string, now: Date): Promise<boolean> {
      const updated = await db
        .update(schema.invites)
        .set({
          usesCount: sql`${schema.invites.usesCount} + 1`,
        })
        .where(
          and(
            eq(schema.invites.id, inviteId),
            isNull(schema.invites.revokedAt),
            gt(schema.invites.expiresAt, now),
            lt(schema.invites.usesCount, schema.invites.maxUses),
          ),
        )
        .returning({ id: schema.invites.id })

      return updated.length > 0
    },

    async releaseUse(inviteId: string): Promise<void> {
      await db
        .update(schema.invites)
        .set({
          usesCount: sql`CASE WHEN ${schema.invites.usesCount} > 0 THEN ${schema.invites.usesCount} - 1 ELSE 0 END`,
        })
        .where(eq(schema.invites.id, inviteId))
    },

    async enrollMember(params: {
      courseId: string
      userId: string
      role: 'editor' | 'student'
      canInvite: boolean
      now: Date
    }): Promise<void> {
      await db
        .insert(schema.courseMembers)
        .values({
          courseId: params.courseId,
          userId: params.userId,
          role: params.role,
          canInvite: params.canInvite,
          joinedAt: params.now,
        })
        .onConflictDoNothing()
    },
  }
}
