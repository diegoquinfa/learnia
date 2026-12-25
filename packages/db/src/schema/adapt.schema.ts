import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { courses, lessons } from './index'

/** Learner skips for a concept; suppresses due reviews without erasing evidence. */
export const reviewSkips = sqliteTable(
  'review_skips',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id').references(() => lessons.id, { onDelete: 'cascade' }),
    concept: text('concept').notNull(),
    skippedUntil: integer('skipped_until', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('review_skips_user_course_concept_idx').on(
      table.userId,
      table.courseId,
      table.concept,
    ),
    index('review_skips_user_course_skipped_until_idx').on(
      table.userId,
      table.courseId,
      table.skippedUntil,
    ),
  ],
)
