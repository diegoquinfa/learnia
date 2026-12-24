import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { courses, lessons } from './index'

/** What the author told the AI about a course. Apart from `courses`, whose rows reach learners. */
export const courseBriefs = sqliteTable('course_briefs', {
  courseId: text('course_id')
    .primaryKey()
    .references(() => courses.id, { onDelete: 'cascade' }),
  brief: text('brief').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

export const LESSON_DRAFT_STATUSES = ['queued', 'writing', 'ready', 'failed'] as const

/** What the AI wrote for a lesson, for its editors to accept or discard. Learners never read it. */
export const lessonDrafts = sqliteTable('lesson_drafts', {
  lessonId: text('lesson_id')
    .primaryKey()
    .references(() => lessons.id, { onDelete: 'cascade' }),
  /** The Workflow instance writing it. Every write checks it, so a stopped run changes nothing. */
  runId: text('run_id').notNull(),
  status: text('status', { enum: LESSON_DRAFT_STATUSES }).notNull(),
  contentMarkdown: text('content_markdown').notNull().default(''),
  quizJson: text('quiz_json'),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
