import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export * from './auth.schema'
export * from './oauth.schema'

export const instanceSettings = sqliteTable('instance_settings', {
  id: text('id').primaryKey(),
  registrationMode: text('registration_mode', { enum: ['invite_only', 'open'] })
    .notNull()
    .default('invite_only'),
  aiProvider: text('ai_provider'),
  aiModel: text('ai_model'),
  encryptedAiApiKey: text('encrypted_ai_api_key'),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

export const courses = sqliteTable('courses', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  coverColor: text('cover_color', {
    enum: ['ink', 'signal', 'sand', 'moss', 'clay', 'ocean'],
  })
    .notNull()
    .default('ink'),
  createdByUserId: text('created_by_user_id').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

export const modules = sqliteTable('modules', {
  id: text('id').primaryKey(),
  courseId: text('course_id')
    .notNull()
    .references(() => courses.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  position: integer('position').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

export const lessons = sqliteTable('lessons', {
  id: text('id').primaryKey(),
  moduleId: text('module_id')
    .notNull()
    .references(() => modules.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  contentMarkdown: text('content_markdown').notNull().default(''),
  position: integer('position').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

export const quizzes = sqliteTable('quizzes', {
  id: text('id').primaryKey(),
  lessonId: text('lesson_id')
    .notNull()
    .references(() => lessons.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

export const quizQuestions = sqliteTable('quiz_questions', {
  id: text('id').primaryKey(),
  quizId: text('quiz_id')
    .notNull()
    .references(() => quizzes.id, { onDelete: 'cascade' }),
  prompt: text('prompt').notNull(),
  optionsJson: text('options_json').notNull(),
  correctIndex: integer('correct_index').notNull(),
  explanation: text('explanation').notNull().default(''),
  position: integer('position').notNull(),
})

export const courseMembers = sqliteTable(
  'course_members',
  {
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    role: text('role', { enum: ['owner', 'editor', 'student'] }).notNull(),
    canInvite: integer('can_invite', { mode: 'boolean' }).notNull().default(false),
    joinedAt: integer('joined_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.courseId, table.userId] })],
)

export const invites = sqliteTable('invites', {
  id: text('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  courseId: text('course_id').references(() => courses.id, { onDelete: 'cascade' }),
  instanceRole: text('instance_role', { enum: ['creator', 'learner'] })
    .notNull()
    .default('learner'),
  courseRole: text('course_role', { enum: ['editor', 'student'] }),
  canInvite: integer('can_invite', { mode: 'boolean' }).notNull().default(false),
  createdByUserId: text('created_by_user_id').notNull(),
  maxUses: integer('max_uses').notNull().default(1),
  usesCount: integer('uses_count').notNull().default(0),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

export const lessonProgress = sqliteTable(
  'lesson_progress',
  {
    userId: text('user_id').notNull(),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.lessonId] })],
)

export const quizAttempts = sqliteTable('quiz_attempts', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  quizId: text('quiz_id')
    .notNull()
    .references(() => quizzes.id, { onDelete: 'cascade' }),
  score: integer('score').notNull(),
  maxScore: integer('max_score').notNull(),
  answersJson: text('answers_json').notNull(),
  resultsJson: text('results_json'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

export const lessonNotes = sqliteTable(
  'lesson_notes',
  {
    userId: text('user_id').notNull(),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    contentMarkdown: text('content_markdown').notNull().default(''),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.lessonId] })],
)

export const userAiConfigs = sqliteTable('user_ai_configs', {
  userId: text('user_id').primaryKey(),
  provider: text('provider').notNull(),
  model: text('model').notNull(),
  encryptedApiKey: text('encrypted_api_key').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
