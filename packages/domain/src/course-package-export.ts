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

/** Two copies of one installed course share source keys: only the first keeps them. */
function keysOf(kind: string) {
  const used = new Set<string>()
  return ({ id, sourceKey }: KeyedSource) => {
    if (!sourceKey || used.has(sourceKey)) return deriveKey(kind, id)
    used.add(sourceKey)
    return sourceKey
  }
}

async function buildCourse(course: SourceCourse, includeAiNotes: boolean) {
  const moduleKey = keysOf('module')
  const lessonKey = keysOf('lesson')
  return {
    title: course.title,
    description: course.description,
    coverColor: course.coverColor,
    ...(includeAiNotes && course.brief && { brief: course.brief }),
    modules: await Promise.all(
      course.modules.map(async (mod) => ({
        key: await moduleKey(mod),
        title: mod.title,
        lessons: await Promise.all(
          mod.lessons.map(async (lesson) => {
            const [quiz] = lesson.quizzes
            return {
              key: await lessonKey(lesson),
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
        ),
      })),
    ),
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

  const courseKey = keysOf('course')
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
                key: await courseKey(course),
                ...(await buildCourse(course, includeAiNotes)),
              })),
            ),
          },
        },
  )
  const result = parsePackage(text)
  return result.ok ? { ...result, text } : result
}
