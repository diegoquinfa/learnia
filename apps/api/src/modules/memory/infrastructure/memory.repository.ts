import {
  and,
  asc,
  createDb,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  or,
  schema,
  sql,
  type D1Binding,
} from '@learnia/db'
import type { MemoryRecord, MemorySettings } from '@learnia/domain'

type MemoryRow = typeof schema.memories.$inferSelect
type RevisionRow = typeof schema.memoryRevisions.$inferSelect
type SqlCondition = NonNullable<ReturnType<typeof and>>

const m = schema.memories
const r = schema.memoryRevisions
const events = schema.memoryEvents

/** Revisions kept per memory; undo only ever needs the latest one. */
export const MEMORY_HISTORY_LIMIT = 20
// shortcut: recall ranks lexically in JS over these rows; move ranking into SQL/FTS if budgets must grow.
const PREFERENCE_RECALL_LIMIT = 20
const OBSERVATION_RECALL_LIMIT = 50

export type RevisionedPatch = Partial<
  Pick<MemoryRecord, 'content' | 'status' | 'lessonId' | 'captureMode' | 'expiresAt'>
>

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
      const conditions = [eq(schema.memories.userId, userId), eq(schema.memories.status, 'active')]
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

    async acknowledge(record: MemoryRecord, event: string): Promise<boolean> {
      const saved = await db
        .insert(events)
        .select(sql`SELECT user_id, ${event}, id FROM memories
          WHERE id = ${record.id} AND user_id = ${record.userId} AND revision = ${record.revision}`)
        .onConflictDoNothing()
        .returning()
      return saved.length > 0
    },

    /** The memory a source event created, updated or reaffirmed. */
    async findBySourceEvent(userId: string, sourceEventId: string): Promise<MemoryRecord | null> {
      const revisedBy = db
        .select({ id: events.memoryId })
        .from(events)
        .where(and(eq(events.userId, userId), eq(events.sourceEventId, sourceEventId)))
      const [row] = await db
        .select()
        .from(m)
        .where(
          and(
            eq(m.userId, userId),
            or(eq(m.sourceEventId, sourceEventId), inArray(m.id, revisedBy)),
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

    /** Bounded recall rows: winning preferences and the most relevant live observations. */
    async findForRecall(params: {
      userId: string
      courseId?: string
      lessonId?: string
      now: Date
    }): Promise<MemoryRecord[]> {
      const { userId, courseId, lessonId, now } = params
      const scopeCondition = courseId
        ? or(eq(m.scope, 'learner'), and(eq(m.scope, 'course'), eq(m.courseId, courseId)))
        : eq(m.scope, 'learner')
      const live = and(
        eq(m.userId, userId),
        eq(m.status, 'active'),
        scopeCondition,
        or(isNull(m.expiresAt), gt(m.expiresAt, now)),
      )
      // A learner-wide preference is dropped when a live course preference covers its topic,
      // so the limit can never cut the course row and let the learner one win.
      const overridden = courseId
        ? sql`${m.scope} = 'learner' AND EXISTS (SELECT 1 FROM memories c WHERE c.user_id = ${m.userId}
            AND c.scope = 'course' AND c.course_id = ${courseId} AND c.kind = 'preference'
            AND c.status = 'active' AND c.topic_key = ${m.topicKey}
            AND (c.expires_at IS NULL OR c.expires_at > ${now.getTime()}))`
        : sql`0`
      const courseFirst = desc(sql`${m.scope} = 'course'`)
      const [preferences, observations] = await Promise.all([
        db
          .select()
          .from(m)
          .where(and(live, eq(m.kind, 'preference'), sql`NOT (${overridden})`))
          .orderBy(courseFirst, desc(m.updatedAt))
          .limit(PREFERENCE_RECALL_LIMIT),
        db
          .select()
          .from(m)
          .where(and(live, sql`${m.kind} <> 'preference'`))
          .orderBy(
            desc(sql`${m.lessonId} IS NOT NULL AND ${m.lessonId} = ${lessonId ?? null}`),
            courseFirst,
            desc(m.updatedAt),
          )
          .limit(OBSERVATION_RECALL_LIMIT),
      ])
      return [...preferences, ...observations].map(toRecord)
    },

    /** Inserts a memory with its creation history; false when a unique rule kept it out. */
    async create(record: MemoryRecord): Promise<boolean> {
      const [inserted] = await db.batch([
        db.insert(m).values(record).onConflictDoNothing().returning({ id: m.id }),
        // Selected columns follow memory_revisions table order.
        db.insert(r)
          .select(sql`SELECT ${crypto.randomUUID()}, id, user_id, 1, NULL, NULL, 'created',
          source_event_id, ${record.createdAt.getTime()} FROM memories WHERE id = ${record.id}`),
        db.insert(events).select(sql`SELECT user_id, source_event_id, id FROM memories
          WHERE id = ${record.id} AND source_event_id IS NOT NULL`),
      ])
      return inserted.length > 0
    },

    /**
     * Compare-and-set write: history, update and pruning commit together, and only
     * when the stored revision still equals `expectedRevision`; null otherwise.
     */
    async writeRevision(params: {
      userId: string
      id: string
      expectedRevision: number
      patch: RevisionedPatch
      action: 'updated' | 'undone'
      sourceEventId: string | null
      now: Date
    }): Promise<MemoryRecord | null> {
      const { userId, id, expectedRevision, now } = params
      const historyId = crypto.randomUUID()
      const [, updated] = await db.batch([
        db.insert(r).select(sql`SELECT ${historyId}, id, user_id, revision + 1, content, status,
          ${params.action}, ${params.sourceEventId}, ${now.getTime()}
          FROM memories WHERE id = ${id} AND user_id = ${userId} AND revision = ${expectedRevision}`),
        db
          .update(m)
          .set({ ...params.patch, revision: expectedRevision + 1, updatedAt: now })
          .where(and(eq(m.userId, userId), eq(m.id, id), eq(m.revision, expectedRevision)))
          .returning(),
        db.insert(events)
          .select(sql`SELECT user_id, source_event_id, memory_id FROM memory_revisions
          WHERE id = ${historyId} AND source_event_id IS NOT NULL`),
        db
          .delete(r)
          .where(
            and(
              eq(r.memoryId, id),
              sql`${r.revision} <= (SELECT revision FROM memories WHERE id = ${id}) - ${MEMORY_HISTORY_LIMIT}`,
            ),
          ),
      ])
      return updated[0] ? toRecord(updated[0]) : null
    },

    async findRevision(memoryId: string, revision: number): Promise<RevisionRow | null> {
      const [row] = await db
        .select()
        .from(r)
        .where(and(eq(r.memoryId, memoryId), eq(r.revision, revision)))
        .orderBy(desc(r.createdAt))
        .limit(1)
      return row ?? null
    },

    async deleteById(userId: string, id: string): Promise<boolean> {
      return (await deleteWhere(userId, eq(m.id, id))) > 0
    },

    /** Deletes the memory only if nobody changed it since `expectedRevision`. */
    async deleteAtRevision(userId: string, id: string, expectedRevision: number) {
      return (await deleteWhere(userId, and(eq(m.id, id), eq(m.revision, expectedRevision))!)) > 0
    },

    async clearCourse(userId: string, courseId: string): Promise<number> {
      return deleteWhere(userId, and(eq(m.scope, 'course'), eq(m.courseId, courseId))!)
    },
  }

  /** Deletes owned memories and their history in one transaction; returns the count. */
  async function deleteWhere(userId: string, condition: SqlCondition): Promise<number> {
    const owned = and(eq(m.userId, userId), condition)
    const [, deleted] = await db.batch([
      db.delete(r).where(inArray(r.memoryId, db.select({ id: m.id }).from(m).where(owned))),
      db.delete(m).where(owned).returning({ id: m.id }),
    ])
    return deleted.length
  }
}

export type MemoryRepository = ReturnType<typeof createMemoryRepository>
