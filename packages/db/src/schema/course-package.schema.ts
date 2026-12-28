import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { courses, programs } from './index'

const receipt = {
  installerUserId: text('installer_user_id').notNull(),
  /** Chosen by the client for each confirmed install, so a retry finds the first one. */
  installId: text('install_id').notNull(),
  previewDigest: text('preview_digest').notNull(),
  allowDuplicate: integer('allow_duplicate', { mode: 'boolean' }).notNull().default(false),
  contentDigest: text('content_digest').notNull(),
  packageId: text('package_id'),
  schemaVersion: integer('schema_version').notNull(),
  metadataJson: text('metadata_json').notNull().default('{}'),
  installedAt: integer('installed_at', { mode: 'timestamp_ms' }).notNull(),
}

/** Where an imported course came from. Courses of an imported program are not listed here. */
export const courseInstallations = sqliteTable(
  'course_installations',
  {
    courseId: text('course_id')
      .primaryKey()
      .references(() => courses.id, { onDelete: 'cascade' }),
    ...receipt,
  },
  (table) => [
    uniqueIndex('course_installations_install_idx').on(table.installerUserId, table.installId),
    uniqueIndex('course_installations_default_dup_idx')
      .on(table.installerUserId, table.contentDigest)
      .where(sql`allow_duplicate = 0`),
    index('course_installations_digest_idx').on(table.installerUserId, table.contentDigest),
  ],
)

export const programInstallations = sqliteTable(
  'program_installations',
  {
    programId: text('program_id')
      .primaryKey()
      .references(() => programs.id, { onDelete: 'cascade' }),
    ...receipt,
  },
  (table) => [
    uniqueIndex('program_installations_install_idx').on(table.installerUserId, table.installId),
    uniqueIndex('program_installations_default_dup_idx')
      .on(table.installerUserId, table.contentDigest)
      .where(sql`allow_duplicate = 0`),
    index('program_installations_digest_idx').on(table.installerUserId, table.contentDigest),
  ],
)
