import { sql } from 'drizzle-orm'
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { courses, programs } from './index'

/**
 * One receipt per imported file, with the course or the program it created. The courses of an
 * imported program have no receipt of their own. Both kinds share the table, so an install ID can
 * never create one of each.
 */
export const packageInstallations = sqliteTable(
  'package_installations',
  {
    installerUserId: text('installer_user_id').notNull(),
    /** Chosen by the client for each confirmed install, so a retry finds the first one. */
    installId: text('install_id').notNull(),
    courseId: text('course_id')
      .unique()
      .references(() => courses.id, { onDelete: 'cascade' }),
    /** Never set together with `courseId`. */
    programId: text('program_id')
      .unique()
      .references(() => programs.id, { onDelete: 'cascade' }),
    /** The courses a program was installed with, since its list can change later. */
    programCourseIdsJson: text('program_course_ids_json'),
    previewDigest: text('preview_digest').notNull(),
    allowDuplicate: integer('allow_duplicate', { mode: 'boolean' }).notNull().default(false),
    contentDigest: text('content_digest').notNull(),
    packageId: text('package_id'),
    schemaVersion: integer('schema_version').notNull(),
    metadataJson: text('metadata_json').notNull().default('{}'),
    installedAt: integer('installed_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.installerUserId, table.installId] }),
    uniqueIndex('package_installations_default_dup_idx')
      .on(table.installerUserId, table.contentDigest)
      .where(sql`allow_duplicate = 0`),
    index('package_installations_digest_idx').on(table.installerUserId, table.contentDigest),
  ],
)
