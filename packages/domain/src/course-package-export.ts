import {
  PACKAGE_SCHEMA_VERSION,
  parsePackage,
  sha256,
  type LearniaPackage,
  type PackageIssue,
  type PackageMetadata,
  type PackageProblem,
} from './course-package'
import type { QuizDraft } from './course-writing'
import type { CourseCoverColor } from './roles'

type Source = { id: string; title: string }
type KeyedSource = Source & { sourceKey: string | null }

/** A saved course, with its modules and lessons in order. */
export type SourceCourse = KeyedSource & {
  description: string
  coverColor: CourseCoverColor
  brief?: string
  modules: Array<
    KeyedSource & {
      lessons: Array<
        KeyedSource & { objective: string; contentMarkdown: string; quizzes: QuizDraft[] }
      >
    }
  >
}
export type SourceProgram = Source & { description: string; courses: SourceCourse[] }

type ExportOptions = { metadata?: PackageMetadata; includeAiNotes?: boolean }

/** The same row always gets the same key, and the key never reveals its id. */
const deriveKey = (kind: string, id: string) => sha256(`learnia:${kind}:${id}`)

/**
 * The key of each row, by id. Copies of one course share source keys, and the original derives the key
 * its copies keep: the first row that has a source key keeps it, and the others get a free one.
 */
async function keysOf(kind: string, rows: KeyedSource[]): Promise<Map<string, string>> {
  const keys = new Map<string, string>()
  const used = new Set<string>()
  for (const { id, sourceKey } of rows) {
    if (!sourceKey || used.has(sourceKey)) continue
    keys.set(id, sourceKey)
    used.add(sourceKey)
  }
  await Promise.all(
    rows.map(async ({ id }) => {
      if (keys.has(id)) return
      let key = await deriveKey(kind, id)
      while (used.has(key)) key = await deriveKey(kind, key)
      keys.set(id, key)
    }),
  )
  return keys
}

async function buildCourse(course: SourceCourse, includeAiNotes: boolean) {
  const [moduleKeys, lessonKeys] = await Promise.all([
    keysOf('module', course.modules),
    keysOf(
      'lesson',
      course.modules.flatMap((mod) => mod.lessons),
    ),
  ])
  return {
    title: course.title,
    description: course.description,
    coverColor: course.coverColor,
    ...(includeAiNotes && course.brief && { brief: course.brief }),
    modules: course.modules.map((mod) => ({
      key: moduleKeys.get(mod.id),
      title: mod.title,
      lessons: mod.lessons.map((lesson) => {
        const [quiz] = lesson.quizzes
        return {
          key: lessonKeys.get(lesson.id),
          title: lesson.title,
          ...(includeAiNotes && lesson.objective && { objective: lesson.objective }),
          contentMarkdown: lesson.contentMarkdown,
          ...(quiz && {
            quiz: {
              title: quiz.title,
              questions: quiz.questions.map((question) => ({
                prompt: question.prompt,
                options: question.options,
                correctIndex: question.correctIndex,
                explanation: question.explanation,
              })),
            },
          }),
        }
      }),
    })),
  }
}

/** The data model allows one quiz per lesson. Exporting one of several would lose the rest. */
const repeatedQuizzes = (course: SourceCourse, root: string): PackageIssue[] =>
  course.modules.flatMap((mod, m) =>
    mod.lessons.flatMap((lesson, l) =>
      lesson.quizzes.length > 1
        ? [{ path: `${root}.modules.${m}.lessons.${l}.quiz`, code: 'multiple_quizzes' }]
        : [],
    ),
  )

/** The file of a course or program. It is read back as an import, so whatever leaves can be installed. */
export async function exportPackage(
  source: { course: SourceCourse } | { program: SourceProgram },
  { metadata, includeAiNotes = false }: ExportOptions = {},
): Promise<
  { ok: true; text: string; package: LearniaPackage } | { ok: false; problem: PackageProblem }
> {
  const issues =
    'course' in source
      ? repeatedQuizzes(source.course, 'course')
      : source.program.courses.flatMap((course, c) =>
          repeatedQuizzes(course, `program.courses.${c}`),
        )
  if (issues.length) return { ok: false, problem: { reason: 'invalid', issues } }

  const courseKeys = await keysOf('course', 'program' in source ? source.program.courses : [])
  const text = JSON.stringify(
    'course' in source
      ? {
          format: 'learnia.course',
          schemaVersion: PACKAGE_SCHEMA_VERSION,
          metadata: { packageId: await deriveKey('package', source.course.id), ...metadata },
          course: await buildCourse(source.course, includeAiNotes),
        }
      : {
          format: 'learnia.program',
          schemaVersion: PACKAGE_SCHEMA_VERSION,
          metadata: { packageId: await deriveKey('package', source.program.id), ...metadata },
          program: {
            title: source.program.title,
            description: source.program.description,
            courses: await Promise.all(
              source.program.courses.map(async (course) => ({
                key: courseKeys.get(course.id),
                ...(await buildCourse(course, includeAiNotes)),
              })),
            ),
          },
        },
  )
  const result = parsePackage(text)
  // The validated package, not the draft: what the importer would drop never leaves.
  return result.ok ? { ...result, text: JSON.stringify(result.package) } : result
}
