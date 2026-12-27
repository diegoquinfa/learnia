import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const AI_USAGE_KEY_SOURCES = ['instance', 'byok'] as const
export type AiUsageKeySource = (typeof AI_USAGE_KEY_SOURCES)[number]

export const AI_USAGE_FEATURES = ['tutor', 'author', 'summary', 'course_writing'] as const
export type AiUsageFeature = (typeof AI_USAGE_FEATURES)[number]

/**
 * Hourly pre-aggregated AI usage buckets.
 * Stores usage metrics only (no prompt or response text). Foreign IDs are plain
 * text without cascade deletes so historical totals survive deleted users/courses/lessons.
 * Empty string `''` is used for absent course/lesson IDs so SQLite composite PK UPSERTs
 * merge cleanly instead of creating duplicate NULL rows.
 */
export const aiUsageHourly = sqliteTable(
  'ai_usage_hourly',
  {
    bucketHour: text('bucket_hour').notNull(),
    userId: text('user_id').notNull(),
    keySource: text('key_source', { enum: AI_USAGE_KEY_SOURCES }).notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    feature: text('feature', { enum: AI_USAGE_FEATURES }).notNull(),
    courseId: text('course_id').notNull().default(''),
    lessonId: text('lesson_id').notNull().default(''),
    requestCount: integer('request_count').notNull().default(0),
    conversationCount: integer('conversation_count').notNull().default(0),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    completionTokens: integer('completion_tokens').notNull().default(0),
    totalTokens: integer('total_tokens').notNull().default(0),
    /** Estimated cost in micro-USD (1 USD = 1_000_000 micro-USD) for priced requests. */
    estimatedCostMicroUsd: integer('estimated_cost_micro_usd').notNull().default(0),
    pricedRequestCount: integer('priced_request_count').notNull().default(0),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.bucketHour,
        table.userId,
        table.keySource,
        table.provider,
        table.model,
        table.feature,
        table.courseId,
        table.lessonId,
      ],
    }),
    index('ai_usage_hourly_bucket_idx').on(table.bucketHour),
    index('ai_usage_hourly_user_bucket_idx').on(table.userId, table.bucketHour),
    index('ai_usage_hourly_course_bucket_idx').on(table.courseId, table.bucketHour),
  ],
)
