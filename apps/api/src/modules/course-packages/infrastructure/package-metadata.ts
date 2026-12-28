import { createDb, eq, or, schema, sql, type D1Binding } from '@learnia/db'
import type { PackageMetadata } from '@learnia/domain'

export type PackageKind = 'course' | 'program'

const receipts = schema.packageInstallations

/** The receipt a course or program came with. A course can come inside a program. */
export const selectMetadata = (db: ReturnType<typeof createDb>, kind: PackageKind, id: string) =>
  db
    .select({ metadataJson: receipts.metadataJson, courseId: receipts.courseId })
    .from(receipts)
    .where(
      kind === 'program'
        ? eq(receipts.programId, id)
        : or(
            eq(receipts.courseId, id),
            sql`${id} IN (SELECT value FROM json_each(${receipts.programCourseIdsJson}))`,
          ),
    )

export function readMetadata(
  kind: PackageKind,
  [receipt]: Awaited<ReturnType<typeof selectMetadata>>,
): PackageMetadata {
  const metadata = JSON.parse(receipt?.metadataJson ?? '{}') as PackageMetadata
  if (kind === 'course' && !receipt?.courseId) {
    // It came inside a program: these two name the program.
    delete metadata.packageId
    delete metadata.release
  }
  return metadata
}

/** The credits of an imported course or program, as its file states them. */
export async function findAttribution(binding: D1Binding, kind: PackageKind, id: string) {
  const { credit, license, release, homepage } = readMetadata(
    kind,
    await selectMetadata(createDb(binding), kind, id),
  )
  return credit || license || homepage ? { credit, license, release, homepage } : null
}
