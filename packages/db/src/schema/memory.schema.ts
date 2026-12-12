import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { courses, lessons } from './index'

export const memories = sqliteTable(
  'memories',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    scope: text('scope', { enum: ['learner', 'course'] }).notNull(),
    courseId: text('course_id').references(() => courses.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id').references(() => lessons.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['preference', 'observation', 'goal', 'follow_up'] }).notNull(),
    topicKey: text('topic_key').notNull(),
    content: text('content').notNull(),
    captureMode: text('capture_mode', { enum: ['automatic', 'manual', 'confirmed'] }).notNull(),
    status: text('status', { enum: ['active', 'superseded', 'resolved', 'expired'] })
      .notNull()
      .default('active'),
    /** Source turn identity; a retry of the same event must not duplicate the memory. */
    sourceEventId: text('source_event_id'),
    revision: integer('revision').notNull().default(1),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('memories_user_source_event_idx').on(table.userId, table.sourceEventId),
    index('memories_user_scope_course_status_topic_idx').on(
      table.userId,
      table.scope,
      table.courseId,
      table.status,
      table.topicKey,
    ),
    index('memories_user_status_expiry_idx').on(table.userId, table.status, table.expiresAt),
    uniqueIndex('memories_active_preference_idx')
      .on(table.userId, table.scope, sql`ifnull(${table.courseId}, '')`, table.topicKey)
      .where(sql`${table.kind} = 'preference' AND ${table.status} = 'active'`),
  ],
)

export const memoryRevisions = sqliteTable(
  'memory_revisions',
  {
    id: text('id').primaryKey(),
    memoryId: text('memory_id')
      .notNull()
      .references(() => memories.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    revision: integer('revision').notNull(),
    previousContent: text('previous_content'),
    previousStatus: text('previous_status', {
      enum: ['active', 'superseded', 'resolved', 'expired'],
    }),
    action: text('action', {
      enum: ['created', 'updated', 'undone', 'superseded', 'resolved', 'expired'],
    }).notNull(),
    /** Event that produced this revision, so a late replay never reapplies an older change. */
    sourceEventId: text('source_event_id'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('memory_revisions_memory_revision_idx').on(table.memoryId, table.revision),
    index('memory_revisions_user_source_event_idx').on(table.userId, table.sourceEventId),
  ],
)

/** Idempotency keys outlive the undo window, but never the memory itself. */
export const memoryEvents = sqliteTable(
  'memory_events',
  {
    userId: text('user_id').notNull(),
    sourceEventId: text('source_event_id').notNull(),
    memoryId: text('memory_id')
      .notNull()
      .references(() => memories.id, { onDelete: 'cascade' }),
  },
  (table) => [
    uniqueIndex('memory_events_owner_source_idx').on(table.userId, table.sourceEventId),
    index('memory_events_memory_idx').on(table.memoryId),
  ],
)

export const memorySettings = sqliteTable('memory_settings', {
  userId: text('user_id').primaryKey(),
  memoryEnabled: integer('memory_enabled', { mode: 'boolean' }).notNull().default(false),
  automaticCaptureEnabled: integer('automatic_capture_enabled', { mode: 'boolean' })
    .notNull()
    .default(false),
  recallEnabled: integer('recall_enabled', { mode: 'boolean' }).notNull().default(true),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

export const tutorThreads = sqliteTable(
  'tutor_threads',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    summary: text('summary'),
    status: text('status', { enum: ['active', 'archived'] })
      .notNull()
      .default('active'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('tutor_threads_user_course_lesson_status_idx').on(
      table.userId,
      table.courseId,
      table.lessonId,
      table.status,
    ),
    uniqueIndex('tutor_threads_one_active_idx')
      .on(table.userId, table.courseId, table.lessonId)
      .where(sql`${table.status} = 'active'`),
  ],
)

export const tutorThreadMessages = sqliteTable(
  'tutor_thread_messages',
  {
    id: text('id').primaryKey(),
    threadId: text('thread_id')
      .notNull()
      .references(() => tutorThreads.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    role: text('role', { enum: ['user', 'assistant', 'system'] }).notNull(),
    content: text('content').notNull(),
    style: text('style'),
    activityMode: text('activity_mode', {
      enum: ['chat', 'practice', 'assess', 'review'],
    }),
    metadataJson: text('metadata_json'),
    /** Client turn identity; a retried append of the same turn stores it once. */
    turnId: text('turn_id'),
    position: integer('position').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('tutor_thread_messages_thread_position_idx').on(table.threadId, table.position),
    uniqueIndex('tutor_thread_messages_thread_turn_role_idx')
      .on(table.threadId, table.turnId, table.role)
      .where(sql`${table.turnId} is not null`),
  ],
)
