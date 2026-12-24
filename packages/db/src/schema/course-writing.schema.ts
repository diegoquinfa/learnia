import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { courses } from './index'

/** What the author told the AI about a course. Apart from `courses`, whose rows reach learners. */
export const courseBriefs = sqliteTable('course_briefs', {
  courseId: text('course_id')
    .primaryKey()
    .references(() => courses.id, { onDelete: 'cascade' }),
  brief: text('brief').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
