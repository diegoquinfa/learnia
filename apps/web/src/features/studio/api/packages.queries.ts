import { ERROR_CODES, PACKAGE_LIMITS, type PackageMetadata } from '@learnia/domain'
import { ApiError, api } from '#/shared/api/client'

export type PackageKind = 'course' | 'program'

export type PackagePreview = {
  kind: PackageKind
  title: string
  metadata: PackageMetadata
  counts: Record<'courses' | 'modules' | 'lessons' | 'quizzes' | 'questions', number>
  hasAiNotes: boolean
  contentDigest: string
  previewDigest: string
  /** Something the user already installed with the same content. */
  duplicate: { kind: PackageKind; id: string } | null
}

type InstalledPackage =
  | { kind: 'course'; courseId: string }
  | { kind: 'program'; programId: string; courseIds: string[] }

export type ExportOptions = {
  includeAiNotes: boolean
  metadata: Pick<PackageMetadata, 'credit' | 'license' | 'release' | 'homepage'>
}

export const exportPackage = (kind: PackageKind, id: string, options: ExportOptions) =>
  api.download(`/${kind}s/${encodeURIComponent(id)}/export`, options)

/** The text of a chosen file, refused before reading it when it cannot be a package. */
export async function readPackageFile(file: File): Promise<string> {
  if (file.size > PACKAGE_LIMITS.bytes) {
    throw new ApiError(ERROR_CODES.COURSE_PACKAGE_TOO_LARGE, 413, {
      kilobytes: PACKAGE_LIMITS.bytes / 1024,
      rows: PACKAGE_LIMITS.rows,
    })
  }
  return file.text()
}

export const previewPackage = (text: string) =>
  api.upload<PackagePreview>('/course-packages/preview', text)

/** The same `installId` in a retry returns the first install instead of a second one. */
export const installPackage = (
  text: string,
  { previewDigest, duplicate }: PackagePreview,
  installId: string,
) =>
  api.upload<InstalledPackage>(
    `/course-packages/install?allowDuplicate=${duplicate !== null}`,
    text,
    { 'Learnia-Preview-Digest': previewDigest, 'Learnia-Install-Id': installId },
  )
