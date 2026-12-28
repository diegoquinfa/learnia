import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  sqliteView,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

export * from './adapt.schema'
export * from './ai-usage.schema'
export * from './auth.schema'
export * from './course-package.schema'
export * from './course-writing.schema'
export * from './memory.schema'
export * from './oauth.schema'

export const instanceSettings = sqliteTable('instance_settings', {
  id: text('id').primaryKey(),
  registrationMode: text('registration_mode', { enum: ['invite_only', 'open'] })
    .notNull()
    .default('invite_only'),
  aiProvider: text('ai_provider'),
  aiModel: text('ai_model'),
  /** Set for a custom provider that speaks the `ai_provider` API. */
  aiBaseUrl: text('ai_base_url'),
  encryptedAiApiKey: text('encrypted_ai_api_key'),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

/** Optional container that orders courses, e.g. English -> A1, A2. */
export const programs = sqliteTable('programs', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  createdByUserId: text('created_by_user_id').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

/** Students of every course in the program, including courses added later. */
export const programMembers = sqliteTable(
  'program_members',
  {
    programId: text('program_id')
      .notNull()
      .references(() => programs.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    joinedAt: integer('joined_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.programId, table.userId] }),
    index('program_members_user_idx').on(table.userId),
  ],
)

export const courses = sqliteTable(
  'courses',
  {
    id: text('id').primaryKey(),
    /** Its key in the package it was imported from. For exports only: API responses leave it out. */
    sourceKey: text('source_key'),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    coverColor: text('cover_color', {
      enum: ['ink', 'signal', 'sand', 'moss', 'clay', 'ocean'],
    })
      .notNull()
      .default('ink'),
    programId: text('program_id').references(() => programs.id, { onDelete: 'set null' }),
    /** Order inside the program; meaningless for standalone courses. */
    position: integer('position').notNull().default(0),
    createdByUserId: text('created_by_user_id').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('courses_program_idx').on(table.programId)],
)

export const modules = sqliteTable('modules', {
  id: text('id').primaryKey(),
  sourceKey: text('source_key'),
  courseId: text('course_id')
    .notNull()
    .references(() => courses.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  position: integer('position').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

export const lessons = sqliteTable('lessons', {
  id: text('id').primaryKey(),
  sourceKey: text('source_key'),
  moduleId: text('module_id')
    .notNull()
    .references(() => modules.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  /** What the learner can do after it. Written for the AI, so only editors see it. */
  objective: text('objective').notNull().default(''),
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

/**
 * Who can read a course and with which role: direct members plus program members.
 * Read access from here; write memberships to `course_members` or `program_members`.
 */
export const courseAccess = sqliteView('course_access', {
  courseId: text('course_id').notNull(),
  userId: text('user_id').notNull(),
  role: text('role', { enum: ['owner', 'editor', 'student'] }).notNull(),
  canInvite: integer('can_invite', { mode: 'boolean' }).notNull(),
  joinedAt: integer('joined_at', { mode: 'timestamp_ms' }).notNull(),
  viaProgram: integer('via_program', { mode: 'boolean' }).notNull(),
}).as(sql`
  SELECT course_id, user_id, role, can_invite, joined_at, 0 AS via_program
  FROM course_members
  UNION ALL
  SELECT c.id, pm.user_id, 'student', 0, pm.joined_at, 1
  FROM program_members pm
  INNER JOIN courses c ON c.program_id = pm.program_id
  WHERE NOT EXISTS (
    SELECT 1 FROM course_members cm
    WHERE cm.course_id = c.id AND cm.user_id = pm.user_id
  )
`)

export const invites = sqliteTable('invites', {
  id: text('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  courseId: text('course_id').references(() => courses.id, { onDelete: 'cascade' }),
  /** Never set together with `courseId`. */
  programId: text('program_id').references(() => programs.id, { onDelete: 'cascade' }),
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

export const practiceEvidence = sqliteTable(
  'practice_evidence',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    concept: text('concept').notNull(),
    /** Attempt identity; a retry of the same event must not double-count. */
    sourceEventId: text('source_event_id').notNull(),
    activityMode: text('activity_mode', {
      enum: ['chat', 'practice', 'assess', 'review'],
    }).notNull(),
    exerciseType: text('exercise_type', {
      enum: [
        'multiple_choice',
        'gap_fill',
        'true_false',
        'flashcard',
        'open_response',
        'code_exercise',
      ],
    }).notNull(),
    outcome: text('outcome', { enum: ['correct', 'incorrect', 'unverified'] }).notNull(),
    hintUsed: integer('hint_used', { mode: 'boolean' }).notNull().default(false),
    scored: integer('scored', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('practice_evidence_user_source_event_idx').on(table.userId, table.sourceEventId),
    index('practice_evidence_user_course_lesson_idx').on(
      table.userId,
      table.courseId,
      table.lessonId,
    ),
  ],
)

export const flashcards = sqliteTable(
  'flashcards',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    /** Creation event identity; a retry must not duplicate the card. */
    sourceEventId: text('source_event_id').notNull(),
    front: text('front').notNull(),
    back: text('back').notNull(),
    concept: text('concept').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('flashcards_user_source_event_idx').on(table.userId, table.sourceEventId),
    index('flashcards_user_course_lesson_idx').on(table.userId, table.courseId, table.lessonId),
  ],
)

export const userAiConfigs = sqliteTable('user_ai_configs', {
  userId: text('user_id').primaryKey(),
  provider: text('provider').notNull(),
  model: text('model').notNull(),
  /** Set for a custom provider that speaks the `provider` API. */
  baseUrl: text('base_url'),
  encryptedApiKey: text('encrypted_api_key').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
