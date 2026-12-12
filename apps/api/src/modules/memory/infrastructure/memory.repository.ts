import { and, asc, createDb, desc, eq, isNull, or, schema, type D1Binding } from '@learnia/db'
import type { MemoryRecord, MemorySettings } from '@learnia/domain'

type MemoryRow = typeof schema.memories.$inferSelect
type RevisionRow = typeof schema.memoryRevisions.$inferSelect

export const toRecord = (row: MemoryRow): MemoryRecord => ({
  id: row.id,
  userId: row.userId,
  scope: row.scope,
  courseId: row.courseId ?? null,
  lessonId: row.lessonId ?? null,
  kind: row.kind,
  topicKey: row.topicKey,
  content: row.content,
  captureMode: row.captureMode,
  status: row.status,
  sourceEventId: row.sourceEventId ?? null,
  revision: row.revision,
  expiresAt: row.expiresAt ?? null,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
})

export const DEFAULT_MEMORY_SETTINGS = {
  memoryEnabled: false,
  automaticCaptureEnabled: false,
  recallEnabled: true,
} as const

export function createMemoryRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async getSettings(userId: string): Promise<MemorySettings> {
      const [row] = await db
        .select()
        .from(schema.memorySettings)
        .where(eq(schema.memorySettings.userId, userId))
        .limit(1)
      if (!row) {
        return { userId, ...DEFAULT_MEMORY_SETTINGS, updatedAt: new Date(0) }
      }
      return {
        userId: row.userId,
        memoryEnabled: row.memoryEnabled,
        automaticCaptureEnabled: row.automaticCaptureEnabled,
        recallEnabled: row.recallEnabled,
        updatedAt: row.updatedAt,
      }
    },

    async upsertSettings(
      userId: string,
      patch: Partial<Omit<MemorySettings, 'userId' | 'updatedAt'>>,
      now: Date,
    ): Promise<MemorySettings> {
      const current = await this.getSettings(userId)
      const next = { ...current, ...patch, userId, updatedAt: now }
      await db
        .insert(schema.memorySettings)
        .values({
          userId,
          memoryEnabled: next.memoryEnabled,
          automaticCaptureEnabled: next.automaticCaptureEnabled,
          recallEnabled: next.recallEnabled,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: schema.memorySettings.userId,
          set: {
            memoryEnabled: next.memoryEnabled,
            automaticCaptureEnabled: next.automaticCaptureEnabled,
            recallEnabled: next.recallEnabled,
            updatedAt: now,
          },
        })
      return next
    },

    async listByOwner(
      userId: string,
      filter: { scope?: 'learner' | 'course'; courseId?: string },
    ): Promise<MemoryRecord[]> {
      const conditions = [
        eq(schema.memories.userId, userId),
        eq(schema.memories.status, 'active'),
      ]
      if (filter.scope) conditions.push(eq(schema.memories.scope, filter.scope))
      if (filter.scope === 'course' && filter.courseId) {
        conditions.push(eq(schema.memories.courseId, filter.courseId))
      }
      const rows = await db
        .select()
        .from(schema.memories)
        .where(and(...conditions))
        .orderBy(asc(schema.memories.topicKey), asc(schema.memories.createdAt))
      return rows.map(toRecord)
    },

    async findById(userId: string, id: string): Promise<MemoryRecord | null> {
      const [row] = await db
        .select()
        .from(schema.memories)
        .where(and(eq(schema.memories.userId, userId), eq(schema.memories.id, id)))
        .limit(1)
      return row ? toRecord(row) : null
    },

    async findBySourceEvent(
      userId: string,
      sourceEventId: string,
    ): Promise<MemoryRecord | null> {
      const [row] = await db
        .select()
        .from(schema.memories)
        .where(
          and(
            eq(schema.memories.userId, userId),
            eq(schema.memories.sourceEventId, sourceEventId),
          ),
        )
        .limit(1)
      return row ? toRecord(row) : null
    },

    async findActivePreference(
      userId: string,
      scope: 'learner' | 'course',
      courseId: string | null,
      topicKey: string,
    ): Promise<MemoryRecord | null> {
      const courseCondition = courseId
        ? eq(schema.memories.courseId, courseId)
        : isNull(schema.memories.courseId)
      const [row] = await db
        .select()
        .from(schema.memories)
        .where(
          and(
            eq(schema.memories.userId, userId),
            eq(schema.memories.scope, scope),
            courseCondition,
            eq(schema.memories.topicKey, topicKey),
            eq(schema.memories.kind, 'preference'),
            eq(schema.memories.status, 'active'),
          ),
        )
        .limit(1)
      return row ? toRecord(row) : null
    },

    async findForRecall(userId: string, courseId?: string): Promise<MemoryRecord[]> {
      const scopeCondition = courseId
        ? or(
            eq(schema.memories.scope, 'learner'),
            and(
              eq(schema.memories.scope, 'course'),
              eq(schema.memories.courseId, courseId),
            ),
          )
        : eq(schema.memories.scope, 'learner')
      const rows = await db
        .select()
        .from(schema.memories)
        .where(
          and(
            eq(schema.memories.userId, userId),
            eq(schema.memories.status, 'active'),
            scopeCondition,
          ),
        )
        .orderBy(asc(schema.memories.topicKey), asc(schema.memories.createdAt))
      return rows.map(toRecord)
    },

    async insert(record: MemoryRecord) {
      await db.insert(schema.memories).values({ ...record })
      return record
    },

    async update(
      userId: string,
      id: string,
      patch: Partial<MemoryRecord>,
    ): Promise<MemoryRecord | null> {
      const [row] = await db
        .update(schema.memories)
        .set(patch)
        .where(and(eq(schema.memories.userId, userId), eq(schema.memories.id, id)))
        .returning()
      return row ? toRecord(row) : null
    },

    async insertRevision(row: RevisionRow) {
      await db.insert(schema.memoryRevisions).values(row)
    },

    async findRevision(memoryId: string, revision: number): Promise<RevisionRow | null> {
      const [row] = await db
        .select()
        .from(schema.memoryRevisions)
        .where(
          and(
            eq(schema.memoryRevisions.memoryId, memoryId),
            eq(schema.memoryRevisions.revision, revision),
          ),
        )
        .orderBy(desc(schema.memoryRevisions.createdAt))
        .limit(1)
      return row ?? null
    },

    async deleteById(userId: string, id: string): Promise<boolean> {
      await db
        .delete(schema.memoryRevisions)
        .where(
          and(
            eq(schema.memoryRevisions.userId, userId),
            eq(schema.memoryRevisions.memoryId, id),
          ),
        )
      const deleted = await db
        .delete(schema.memories)
        .where(and(eq(schema.memories.userId, userId), eq(schema.memories.id, id)))
        .returning({ id: schema.memories.id })
      return deleted.length > 0
    },

    async clearCourse(userId: string, courseId: string): Promise<number> {
      const rows = await db
        .select({ id: schema.memories.id })
        .from(schema.memories)
        .where(
          and(
            eq(schema.memories.userId, userId),
            eq(schema.memories.scope, 'course'),
            eq(schema.memories.courseId, courseId),
          ),
        )
      for (const row of rows) {
        await db
          .delete(schema.memoryRevisions)
          .where(eq(schema.memoryRevisions.memoryId, row.id))
        await db
          .delete(schema.memories)
          .where(
            and(eq(schema.memories.userId, userId), eq(schema.memories.id, row.id)),
          )
      }
      return rows.length
    },
  }
}

export type MemoryRepository = ReturnType<typeof createMemoryRepository>
