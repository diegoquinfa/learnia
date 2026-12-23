import {
  and,
  createDb,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  schema,
  sql,
  type D1Binding,
} from '@learnia/db'

export type TutorThreadRow = typeof schema.tutorThreads.$inferSelect
export type TutorThreadMessageRow = typeof schema.tutorThreadMessages.$inferSelect

export type NewTutorThreadMessage = {
  role: 'user' | 'assistant' | 'system'
  content: string
  style?: string | null
  activityMode?: 'chat' | 'practice' | 'assess' | 'review' | null
  metadataJson?: string | null
  turnId?: string | null
}

/** One learner's threads in one lesson. */
export type ThreadScope = { userId: string; courseId: string; lessonId: string }

export type MessagePage = { messages: TutorThreadMessageRow[]; hasMore: boolean }

export type ArchivedThread = {
  id: string
  createdAt: Date
  updatedAt: Date
  preview: string | null
  messageCount: number
}

export type OpenedThread =
  | { thread: TutorThreadRow; refused?: never }
  | { thread?: never; refused: 'thread_stale' }
  | { thread?: never; refused: 'thread_conflict'; activeThreadId?: string }

export type AppendResult = 'stored' | 'thread_stale' | 'turn_conflict'

const T = schema.tutorThreads
const M = schema.tutorThreadMessages

type TurnRow = {
  turn_id: string | null
  role: string
  content: string
  style: string | null
  activity_mode: string | null
  metadata_json: string | null
}

const sameTurnPayload = (stored: TurnRow, incoming: NewTutorThreadMessage) =>
  stored.content === incoming.content &&
  (stored.style ?? null) === (incoming.style ?? null) &&
  (stored.activity_mode ?? null) === (incoming.activityMode ?? null) &&
  (stored.metadata_json ?? null) === (incoming.metadataJson ?? null)

const chunk = <Item>(items: Item[], size: number) => {
  const groups: Item[][] = []
  for (let i = 0; i < items.length; i += size) groups.push(items.slice(i, i + size))
  return groups
}

const hasTurnConflict = (rows: TurnRow[], messages: NewTutorThreadMessage[]) => {
  const byKey = new Map<string, TurnRow>()
  for (const row of rows) {
    if (row.turn_id) byKey.set(`${row.turn_id}\0${row.role}`, row)
  }
  for (const m of messages) {
    if (!m.turnId) continue
    const existing = byKey.get(`${m.turnId}\0${m.role}`)
    if (existing && !sameTurnPayload(existing, m)) return true
  }
  return false
}

// Next position computed in the same statement, and only while the thread is still active, so
// racing appends never share a position and a reset or deletion is never written past.
const APPEND_SQL = `INSERT INTO tutor_thread_messages
  (id, thread_id, user_id, role, content, style, activity_mode, metadata_json, turn_id, position, created_at)
SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?,
  COALESCE((SELECT MAX(position) FROM tutor_thread_messages WHERE thread_id = ?), -1) + 1, ?
WHERE EXISTS (SELECT 1 FROM tutor_threads WHERE id = ? AND status = 'active')
  AND NOT EXISTS (SELECT 1 FROM tutor_thread_messages AS stored
    JOIN json_each(?) AS sent
      ON stored.turn_id = sent.value ->> 'turnId' AND stored.role = sent.value ->> 'role'
    WHERE stored.thread_id = ?
      AND (stored.content IS NOT sent.value ->> 'content'
        OR stored.style IS NOT sent.value ->> 'style'
        OR stored.activity_mode IS NOT sent.value ->> 'activityMode'
        OR stored.metadata_json IS NOT sent.value ->> 'metadataJson'))
ON CONFLICT DO NOTHING`

export function createTutorThreadRepository(binding: D1Binding) {
  const db = createDb(binding)
  const inScope = (s: ThreadScope) =>
    and(eq(T.userId, s.userId), eq(T.courseId, s.courseId), eq(T.lessonId, s.lessonId))
  // Retired ids stay as empty archived rows, so a late append cannot start them again.
  const insertThread = (
    s: ThreadScope,
    id: string,
    status: 'active' | 'archived',
    now: Date,
    title = 'New conversation',
  ) =>
    db
      .insert(T)
      .values({ id, ...s, title, summary: null, status, createdAt: now, updatedAt: now })
      .onConflictDoNothing()

  async function getActiveThread(s: ThreadScope): Promise<TutorThreadRow | null> {
    const [row] = await db
      .select()
      .from(T)
      .where(and(inScope(s), eq(T.status, 'active')))
      .orderBy(desc(T.createdAt))
      .limit(1)
    return row ?? null
  }

  async function getThread(id: string): Promise<TutorThreadRow | null> {
    const [row] = await db.select().from(T).where(eq(T.id, id)).limit(1)
    return row ?? null
  }

  const owned = (row: TutorThreadRow | null, s: ThreadScope) =>
    row && row.userId === s.userId && row.courseId === s.courseId && row.lessonId === s.lessonId
      ? row
      : null

  return {
    getActiveThread,

    async getOwnedThread(s: ThreadScope, id: string): Promise<TutorThreadRow | null> {
      return owned(await getThread(id), s)
    },

    /** Whether any thread (anyone's, any status) already uses this id. */
    async threadExists(id: string): Promise<boolean> {
      return (await getThread(id)) !== null
    },

    /** Latest `limit` messages before `before` (a position), in ascending order. */
    async listPage(threadId: string, limit: number, before?: number): Promise<MessagePage> {
      const rows = await db
        .select()
        .from(M)
        .where(
          before === undefined
            ? eq(M.threadId, threadId)
            : and(eq(M.threadId, threadId), lt(M.position, before)),
        )
        .orderBy(desc(M.position))
        .limit(limit + 1)
      return { messages: rows.slice(0, limit).reverse(), hasMore: rows.length > limit }
    },

    /**
     * The active thread to append to. With an id, it is created on first use and must still be
     * this learner's active thread; without one (older clients) the active thread is joined.
     * A known id that is archived or not this learner's is `stale` (never reopened); an unknown id
     * that lost the race for the single active thread is a `conflict` naming the winner.
     */
    async openThread(
      s: ThreadScope,
      title: string,
      now: Date,
      threadId?: string,
    ): Promise<OpenedThread> {
      if (threadId) {
        await insertThread(s, threadId, 'active', now, title)
        const row = await getThread(threadId)
        if (row) {
          return owned(row, s)?.status === 'active' ? { thread: row } : { refused: 'thread_stale' }
        }
        return { refused: 'thread_conflict', activeThreadId: (await getActiveThread(s))?.id }
      }
      const active = await getActiveThread(s)
      if (active) return { thread: active }
      await insertThread(s, crypto.randomUUID(), 'active', now, title)
      const joined = await getActiveThread(s)
      return joined ? { thread: joined } : { refused: 'thread_conflict' }
    },

    /**
     * Appends atomically after the current last position, only while the thread is active.
     * An identical retry of a stored `(turnId, role)` is idempotent; a different payload for the
     * same `(turnId, role)` returns `turn_conflict` without committing siblings. Stored-vs-stale
     * is decided inside the batch transaction itself via `UPDATE ... RETURNING id`.
     */
    async appendMessages(
      thread: TutorThreadRow,
      messages: NewTutorThreadMessage[],
      now: Date,
    ): Promise<AppendResult> {
      if (messages.length === 0) return 'stored'
      // Reject conflicting duplicate (turnId, role) within the same request.
      const seen = new Map<string, NewTutorThreadMessage>()
      for (const m of messages) {
        if (!m.turnId) continue
        const key = `${m.turnId}\0${m.role}`
        const prev = seen.get(key)
        if (
          prev &&
          !sameTurnPayload(
            {
              turn_id: prev.turnId ?? null,
              role: prev.role,
              content: prev.content,
              style: prev.style ?? null,
              activity_mode: prev.activityMode ?? null,
              metadata_json: prev.metadataJson ?? null,
            },
            m,
          )
        ) {
          return 'turn_conflict'
        }
        seen.set(key, m)
      }

      const turnIds = [...new Set(messages.flatMap((m) => (m.turnId ? [m.turnId] : [])))]
      const turnChunks = chunk(turnIds, 50)
      const selectTurnStmt = (ids: string[]) =>
        binding
          .prepare(
            `SELECT turn_id, role, content, style, activity_mode, metadata_json
             FROM tutor_thread_messages
             WHERE thread_id = ? AND turn_id IN (${ids.map(() => '?').join(', ')})`,
          )
          .bind(thread.id, ...ids)

      if (turnChunks.length > 0) {
        const preRows: TurnRow[] = []
        for (const ids of turnChunks) {
          const res = await selectTurnStmt(ids).all<TurnRow>()
          preRows.push(...res.results)
        }
        if (hasTurnConflict(preRows, messages)) return 'turn_conflict'
      }

      const at = now.getTime()
      // Native D1 batch (one transaction): drizzle 0.45 cannot batch raw SQL on D1.
      const insert = binding.prepare(APPEND_SQL)
      // One parameter for the whole request: any turn taken meanwhile blocks every insert.
      const sent = JSON.stringify(messages)
      const results = await binding.batch([
        ...messages.map((m) =>
          insert.bind(
            crypto.randomUUID(),
            thread.id,
            thread.userId,
            m.role,
            m.content,
            m.style ?? null,
            m.activityMode ?? null,
            m.metadataJson ?? null,
            m.turnId ?? null,
            thread.id, // MAX(position) lookup
            at,
            thread.id, // still-active guard
            sent,
            thread.id, // turn-conflict guard
          ),
        ),
        binding
          .prepare(
            "UPDATE tutor_threads SET updated_at = ? WHERE id = ? AND status = 'active' RETURNING id",
          )
          .bind(at, thread.id),
        ...turnChunks.map(selectTurnStmt),
      ])
      const updateResult = results[messages.length]
      if (!updateResult?.results || updateResult.results.length === 0) return 'thread_stale'

      if (turnChunks.length > 0) {
        const postRows = results
          .slice(messages.length + 1)
          .flatMap((r: { results?: unknown[] }) => (r.results ?? []) as TurnRow[])
        if (hasTurnConflict(postRows, messages)) return 'turn_conflict'
      }
      return 'stored'
    },

    /** The position the next appended message would take (0 for an empty thread). */
    async nextPosition(threadId: string): Promise<number> {
      const [row] = await db
        .select({ next: sql<number>`COALESCE(MAX(${M.position}), -1) + 1` })
        .from(M)
        .where(eq(M.threadId, threadId))
      return Number(row?.next ?? 0)
    },

    /** Learner and tutor messages with `from <= position < to`, in order. */
    async listRange(threadId: string, from: number, to: number) {
      return db
        .select({ role: M.role, content: M.content })
        .from(M)
        .where(
          and(
            eq(M.threadId, threadId),
            inArray(M.role, ['user', 'assistant']),
            sql`${M.position} >= ${from} AND ${M.position} < ${to}`,
          ),
        )
        .orderBy(M.position)
    },

    /**
     * Replaces the summary only if it is still `previous` (a slower refresh never rolls it back)
     * and the thread is still active (a refresh that outlives a reset or deletion is dropped).
     */
    async setSummary(threadId: string, next: string, previous: string | null) {
      await db
        .update(T)
        .set({ summary: next })
        .where(
          and(
            eq(T.id, threadId),
            eq(T.status, 'active'),
            previous === null ? isNull(T.summary) : eq(T.summary, previous),
          ),
        )
    },

    /**
     * Drops every summary of this learner after a memory is forgotten, so none carries it on.
     * Threads with messages summarize again; inherited summaries have nothing to rebuild from.
     */
    async clearSummaries(userId: string) {
      await db.update(T).set({ summary: null }).where(eq(T.userId, userId))
    },

    /**
     * Earlier conversations in this lesson, latest archived first, each with its opening
     * question. Empty retired rows (resets with no turns, deleted history) are not listed.
     */
    async listArchived(s: ThreadScope, limit: number): Promise<ArchivedThread[]> {
      const rows = await db
        .select({
          id: T.id,
          createdAt: T.createdAt,
          updatedAt: T.updatedAt,
          preview: sql<string | null>`(SELECT content FROM tutor_thread_messages
            WHERE thread_id = tutor_threads.id AND role = 'user' ORDER BY position LIMIT 1)`,
          messageCount: sql<number>`(SELECT COUNT(*) FROM tutor_thread_messages
            WHERE thread_id = tutor_threads.id)`,
        })
        .from(T)
        .where(
          and(
            inScope(s),
            eq(T.status, 'archived'),
            sql`EXISTS (SELECT 1 FROM tutor_thread_messages WHERE thread_id = tutor_threads.id)`,
          ),
        )
        // rowid breaks ties between conversations archived within the same millisecond.
        .orderBy(desc(T.updatedAt), desc(sql`rowid`))
        .limit(limit)
      return rows.map((row) => ({ ...row, messageCount: Number(row.messageCount) }))
    },

    /** Archives the active thread and retires `retiredId`; returns what was active. */
    async archiveActive(
      s: ThreadScope,
      now: Date,
      retiredId?: string,
    ): Promise<TutorThreadRow | null> {
      const archive = db
        .update(T)
        .set({ status: 'archived', updatedAt: now })
        .where(and(inScope(s), eq(T.status, 'active'), retiredId ? eq(T.id, retiredId) : undefined))
        .returning()
      const [archived] = retiredId
        ? await db.batch([archive, insertThread(s, retiredId, 'archived', now)])
        : [await archive]
      return archived[0] ?? null
    },

    /**
     * Deletes every message of this learner in this lesson and returns how many conversations
     * had any. Thread rows stay as empty archived markers, so no retired id can be reopened.
     * A delayed retry for an already-retired `retiredId` (or one owned elsewhere) is a no-op so
     * it cannot wipe a newer active conversation.
     */
    async deleteHistory(s: ThreadScope, now: Date, retiredId?: string): Promise<number> {
      if (retiredId) {
        const existing = await getThread(retiredId)
        if (existing && (!owned(existing, s) || existing.status === 'archived')) return 0
      }
      const ids = db.select({ id: T.id }).from(T).where(inScope(s))
      const remove = db
        .delete(M)
        .where(inArray(M.threadId, ids))
        .returning({ threadId: M.threadId })
      const retire = db
        .update(T)
        .set({ status: 'archived', title: 'New conversation', summary: null, updatedAt: now })
        .where(inScope(s))
      const [deleted] = retiredId
        ? await db.batch([remove, retire, insertThread(s, retiredId, 'archived', now)])
        : await db.batch([remove, retire])
      return new Set(deleted.map(({ threadId }) => threadId)).size
    },
  }
}

export type TutorThreadRepository = ReturnType<typeof createTutorThreadRepository>
