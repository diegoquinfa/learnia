import {
  DomainError,
  ERROR_CODES,
  packageCourses,
  packageDigests,
  parsePackage,
  planInstall,
} from '@learnia/domain'
import type {
  CoursePackageRepository,
  Installed,
  Receipt,
} from '../infrastructure/course-package.repository'
import { packageError } from './package-error'

async function read(text: string) {
  const result = parsePackage(text)
  if (!result.ok) throw packageError(result.problem)
  return { pkg: result.package, digests: await packageDigests(result.package) }
}

/** What a file would install. It writes nothing. */
export async function previewPackage(repo: CoursePackageRepository, userId: string, text: string) {
  const { pkg, digests } = await read(text)
  const courses = packageCourses(pkg)
  const modules = courses.flatMap((course) => course.modules)
  const lessons = modules.flatMap((mod) => mod.lessons)
  const quizzes = lessons.flatMap((lesson) => lesson.quiz ?? [])
  return {
    kind: pkg.format === 'learnia.course' ? ('course' as const) : ('program' as const),
    title: pkg.format === 'learnia.course' ? pkg.course.title : pkg.program.title,
    metadata: pkg.metadata ?? {},
    counts: {
      courses: courses.length,
      modules: modules.length,
      lessons: lessons.length,
      quizzes: quizzes.length,
      questions: quizzes.reduce((total, quiz) => total + quiz.questions.length, 0),
    },
    emptyLessons: lessons.filter((lesson) => !lesson.contentMarkdown.trim()).length,
    hasAiNotes:
      courses.some((course) => course.brief) || lessons.some((lesson) => lesson.objective),
    ...digests,
    duplicate: await repo.findDuplicate(userId, digests.contentDigest),
  }
}

type InstallRequest = {
  userId: string
  installId: string
  previewDigest: string
  allowDuplicate: boolean
}

type InstallResult = Installed & { existing?: true }

const conflict = () => new DomainError(ERROR_CODES.COURSE_PACKAGE_INSTALL_CONFLICT, 409)

/** The first install of a retried request. A retry that asks for something else is refused. */
function replay(receipt: Receipt, request: InstallRequest): InstallResult {
  if (
    !receipt.accessible ||
    receipt.previewDigest !== request.previewDigest ||
    receipt.allowDuplicate !== request.allowDuplicate
  ) {
    throw conflict()
  }
  return { ...receipt.installed, existing: true }
}

export async function installPackage(
  repo: CoursePackageRepository,
  request: InstallRequest,
  text: string,
): Promise<InstallResult> {
  const { pkg, digests } = await read(text)
  if (digests.previewDigest !== request.previewDigest) {
    throw new DomainError(ERROR_CODES.COURSE_PACKAGE_CHANGED, 409)
  }

  const findExisting = async () => {
    const receipt = await repo.findReceipt(request.userId, request.installId)
    if (receipt) return replay(receipt, request)
    const duplicate =
      !request.allowDuplicate && (await repo.findDuplicate(request.userId, digests.contentDigest))
    if (duplicate) throw new DomainError(ERROR_CODES.COURSE_PACKAGE_DUPLICATE, 409, duplicate)
    return null
  }
  const existing = await findExisting()
  if (existing) return existing

  const now = new Date()
  const plan = planInstall(pkg, { userId: request.userId, now })
  const saved = await repo.install(plan, {
    installerUserId: request.userId,
    installId: request.installId,
    previewDigest: digests.previewDigest,
    allowDuplicate: request.allowDuplicate,
    contentDigest: digests.contentDigest,
    packageId: pkg.metadata?.packageId ?? null,
    schemaVersion: pkg.schemaVersion,
    metadataJson: JSON.stringify(pkg.metadata ?? {}),
    installedAt: now,
  })
  if (saved) return saved
  // Another request took the same install or content first, or it is one the user cannot open.
  const winner = await findExisting()
  if (winner) return winner
  throw conflict()
}
