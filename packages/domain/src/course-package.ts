import { z } from 'zod'
import { MAX_BRIEF, MAX_OBJECTIVE } from './course-writing'
import { MAX_QUIZ_QUESTIONS, quizQuestionSchema } from './quiz'
import { courseCoverColorSchema } from './roles'
import { unsafeMarkdown } from './unsafe-markdown'

export const PACKAGE_SCHEMA_VERSION = 1

/** For the whole file, course or program. `rows` counts courses, modules, lessons, quizzes and questions. */
export const PACKAGE_LIMITS = { bytes: 512 * 1024, rows: 800 } as const

/** No row needs more JSON values than this, so a file with more is rejected before validation. */
const MAX_VALUES = PACKAGE_LIMITS.rows * 16
const MAX_ISSUES = 20

/** Stays under D1's limit of 100 bound parameters per statement. */
export const MAX_PROGRAM_COURSES = 50

const key = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/)
  .optional()
const title = z.string().trim().min(1).max(200)
const description = z.string().max(2000).default('')

const lessonSchema = z.strictObject({
  key,
  title,
  objective: z.string().trim().max(MAX_OBJECTIVE).optional(),
  contentMarkdown: z.string().default(''),
  quiz: z
    .strictObject({
      title,
      questions: z.array(quizQuestionSchema.strict()).min(1).max(MAX_QUIZ_QUESTIONS),
    })
    .optional(),
})

const courseSchema = z.strictObject({
  title,
  description,
  coverColor: courseCoverColorSchema.default('ink'),
  brief: z.string().trim().max(MAX_BRIEF).optional(),
  modules: z.array(z.strictObject({ key, title, lessons: z.array(lessonSchema) })),
})

const programSchema = z.strictObject({
  title,
  description,
  courses: z.array(courseSchema.extend({ key })).max(MAX_PROGRAM_COURSES),
})

const label = z.string().max(200).optional()

/** Unlike the content, unknown fields here are dropped: `exportedAt` never reaches a digest. */
export const packageMetadataSchema = z.object({
  packageId: label,
  release: label,
  credit: label,
  license: label,
  language: label,
  homepage: z
    .url({ protocol: /^https$/, hostname: z.regexes.domain })
    .max(200)
    .optional(),
})

const envelope = {
  schemaVersion: z.literal(PACKAGE_SCHEMA_VERSION),
  metadata: packageMetadataSchema.optional(),
}

export const coursePackageV1Schema = z.object({
  format: z.literal('learnia.course'),
  ...envelope,
  course: courseSchema,
})
export const programPackageV1Schema = z.object({
  format: z.literal('learnia.program'),
  ...envelope,
  program: programSchema,
})
const packageSchema = z.discriminatedUnion('format', [
  coursePackageV1Schema,
  programPackageV1Schema,
])

export type LearniaPackage = z.infer<typeof packageSchema>
export type PackageCourse = z.infer<typeof courseSchema> & { key?: string }
export type PackageMetadata = z.infer<typeof packageMetadataSchema>

/** Where the problem is and its kind, never the text found there. */
export type PackageIssue = { path: string; code: string }
export type PackageProblem =
  | { reason: 'invalid_json' | 'unsupported_format' }
  | { reason: 'unsupported_version'; supported: number[] }
  | { reason: 'too_large'; limit: keyof typeof PACKAGE_LIMITS }
  | { reason: 'invalid'; issues: PackageIssue[] }

export type PackageResult =
  | { ok: true; package: LearniaPackage }
  | { ok: false; problem: PackageProblem }

export const packageCourses = (pkg: LearniaPackage): PackageCourse[] =>
  pkg.format === 'learnia.course' ? [pkg.course] : pkg.program.courses

/**
 * What must be caught before the schema runs. It stops at the first value over the limit, so a hostile
 * file costs no more than a large one, and finds `__proto__`, which a strict schema lets through.
 */
function hostileShape(root: unknown): 'too_many_values' | 'proto' | null {
  const pending = [root]
  let seen = 1
  for (let value = pending.pop(); value !== undefined; value = pending.pop()) {
    if (typeof value !== 'object' || value === null) continue
    for (const name in value) {
      if (++seen > MAX_VALUES) return 'too_many_values'
      if (name === '__proto__') return 'proto'
      pending.push((value as Record<string, unknown>)[name])
    }
  }
  return null
}

const countRows = (courses: PackageCourse[]) =>
  courses
    .flatMap((course) => course.modules)
    .flatMap((mod) => mod.lessons)
    .reduce(
      (rows, { quiz }) => rows + 1 + (quiz ? 1 + quiz.questions.length : 0),
      courses.reduce((rows, course) => rows + 1 + course.modules.length, 0),
    )

/** What the schema cannot see: repeated keys and content that could run in a browser. */
function contentIssues(pkg: LearniaPackage): PackageIssue[] {
  const issues: PackageIssue[] = []
  const checkKey = (used: Set<string>, value: string | undefined, path: string) => {
    if (value === undefined) return
    if (used.has(value)) issues.push({ path: `${path}.key`, code: 'duplicate_key' })
    used.add(value)
  }
  const courseKeys = new Set<string>()
  packageCourses(pkg).forEach((course, c) => {
    const root = pkg.format === 'learnia.course' ? 'course' : `program.courses.${c}`
    checkKey(courseKeys, course.key, root)
    const moduleKeys = new Set<string>()
    const lessonKeys = new Set<string>()
    course.modules.forEach((mod, m) => {
      checkKey(moduleKeys, mod.key, `${root}.modules.${m}`)
      mod.lessons.forEach((lesson, l) => {
        const path = `${root}.modules.${m}.lessons.${l}`
        checkKey(lessonKeys, lesson.key, path)
        const code = unsafeMarkdown(lesson.contentMarkdown)
        if (code) issues.push({ path: `${path}.contentMarkdown`, code })
      })
    })
  })
  return issues
}

const failed = (problem: PackageProblem): PackageResult => ({ ok: false, problem })
const invalid = (issues: PackageIssue[]) =>
  failed({ reason: 'invalid', issues: issues.slice(0, MAX_ISSUES) })

/** Reads an untrusted package file. */
export function parsePackage(text: string): PackageResult {
  if (new TextEncoder().encode(text).length > PACKAGE_LIMITS.bytes) {
    return failed({ reason: 'too_large', limit: 'bytes' })
  }
  let json: { format?: unknown; schemaVersion?: unknown } | null
  try {
    json = JSON.parse(text)
  } catch {
    return failed({ reason: 'invalid_json' })
  }
  if (json?.format !== 'learnia.course' && json?.format !== 'learnia.program') {
    return failed({ reason: 'unsupported_format' })
  }
  if (json.schemaVersion !== PACKAGE_SCHEMA_VERSION) {
    return failed({ reason: 'unsupported_version', supported: [PACKAGE_SCHEMA_VERSION] })
  }
  const hostile = hostileShape(json)
  if (hostile === 'too_many_values') return failed({ reason: 'too_large', limit: 'rows' })
  if (hostile) {
    const path = json.format === 'learnia.course' ? 'course' : 'program'
    return invalid([{ path, code: 'unrecognized_keys' }])
  }

  const { data, error } = packageSchema.safeParse(json)
  if (error) return invalid(error.issues.map(({ path, code }) => ({ path: path.join('.'), code })))
  if (countRows(packageCourses(data)) > PACKAGE_LIMITS.rows) {
    return failed({ reason: 'too_large', limit: 'rows' })
  }
  const issues = contentIssues(data)
  return issues.length ? invalid(issues) : { ok: true, package: data }
}

/** JSON with sorted fields, without the ones named `skip`. */
function canonical(value: unknown, skip?: string): string {
  if (Array.isArray(value)) return `[${value.map((item) => canonical(item, skip)).join(',')}]`
  if (typeof value !== 'object' || value === null) return JSON.stringify(value)
  const record = value as Record<string, unknown>
  const fields = Object.keys(record)
    .filter((name) => name !== skip && record[name] !== undefined)
    .sort()
    .map((name) => `${JSON.stringify(name)}:${canonical(record[name], skip)}`)
  return `{${fields.join(',')}}`
}

export async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** `contentDigest` finds the same content under other keys or credits; `previewDigest`, this exact package. */
export async function packageDigests(pkg: LearniaPackage) {
  const content = pkg.format === 'learnia.course' ? pkg.course : pkg.program
  const [contentDigest, previewDigest] = await Promise.all([
    sha256(canonical(content, 'key')),
    sha256(canonical(pkg)),
  ])
  return { contentDigest, previewDigest }
}
