import { and, asc, createDb, eq, getTableColumns, schema, type D1Binding } from '@learnia/db'
import type { InstallPlan, PackageMetadata, SourceCourse } from '@learnia/domain'

type Kind = 'course' | 'program'
export type Installed =
  | { kind: 'course'; courseId: string }
  | { kind: 'program'; programId: string; courseIds: string[] }
export type Receipt = {
  previewDigest: string
  allowDuplicate: boolean
  accessible: boolean
  installed: Installed
}
type NewReceipt = Omit<typeof schema.courseInstallations.$inferInsert, 'courseId'>

const MAX_BOUND_PARAMS = 100

/** D1 reports a broken unique index only in the message, which Drizzle keeps in `cause`. */
const isUniqueConflict = (error: unknown): boolean =>
  error instanceof Error &&
  (error.message.includes('UNIQUE constraint failed') || isUniqueConflict(error.cause))

function groupBy<T>(rows: T[], id: (row: T) => string) {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const group = groups.get(id(row))
    if (group) group.push(row)
    else groups.set(id(row), [row])
  }
  return (key: string) => groups.get(key) ?? []
}

export function createCoursePackageRepository(binding: D1Binding) {
  const db = createDb(binding)
  const { courses, modules, lessons, quizzes, quizQuestions, courseBriefs } = schema
  const { courseInstallations, programInstallations } = schema

  return {
    /** The saved content of a course, or of every course of a program, in order. */
    async loadSource(
      kind: Kind,
      id: string,
    ): Promise<{ courses: SourceCourse[]; metadata: PackageMetadata }> {
      const selected = kind === 'course' ? eq(courses.id, id) : eq(courses.programId, id)
      // One batch, so the file never mixes two versions of the content.
      const [courseRows, moduleRows, lessonRows, quizRows, questionRows, receipts] = await db.batch(
        [
          db
            .select({ ...getTableColumns(courses), brief: courseBriefs.brief })
            .from(courses)
            .leftJoin(courseBriefs, eq(courseBriefs.courseId, courses.id))
            .where(selected)
            .orderBy(asc(courses.position)),
          db
            .select(getTableColumns(modules))
            .from(modules)
            .innerJoin(courses, eq(modules.courseId, courses.id))
            .where(selected)
            .orderBy(asc(modules.position)),
          db
            .select(getTableColumns(lessons))
            .from(lessons)
            .innerJoin(modules, eq(lessons.moduleId, modules.id))
            .innerJoin(courses, eq(modules.courseId, courses.id))
            .where(selected)
            .orderBy(asc(lessons.position)),
          db
            .select(getTableColumns(quizzes))
            .from(quizzes)
            .innerJoin(lessons, eq(quizzes.lessonId, lessons.id))
            .innerJoin(modules, eq(lessons.moduleId, modules.id))
            .innerJoin(courses, eq(modules.courseId, courses.id))
            .where(selected),
          db
            .select(getTableColumns(quizQuestions))
            .from(quizQuestions)
            .innerJoin(quizzes, eq(quizQuestions.quizId, quizzes.id))
            .innerJoin(lessons, eq(quizzes.lessonId, lessons.id))
            .innerJoin(modules, eq(lessons.moduleId, modules.id))
            .innerJoin(courses, eq(modules.courseId, courses.id))
            .where(selected)
            .orderBy(asc(quizQuestions.position)),
          kind === 'course'
            ? db
                .select({ metadataJson: courseInstallations.metadataJson })
                .from(courseInstallations)
                .where(eq(courseInstallations.courseId, id))
            : db
                .select({ metadataJson: programInstallations.metadataJson })
                .from(programInstallations)
                .where(eq(programInstallations.programId, id)),
        ],
      )

      const modulesOf = groupBy(moduleRows, (row) => row.courseId)
      const lessonsOf = groupBy(lessonRows, (row) => row.moduleId)
      const quizzesOf = groupBy(quizRows, (row) => row.lessonId)
      const questionsOf = groupBy(questionRows, (row) => row.quizId)
      return {
        courses: courseRows.map(({ brief, ...course }) => ({
          ...course,
          brief: brief ?? undefined,
          modules: modulesOf(course.id).map((mod) => ({
            ...mod,
            lessons: lessonsOf(mod.id).map((lesson) => ({
              ...lesson,
              quizzes: quizzesOf(lesson.id).map((quiz) => ({
                title: quiz.title,
                questions: questionsOf(quiz.id).map(({ optionsJson, ...question }) => ({
                  ...question,
                  options: JSON.parse(optionsJson) as string[],
                })),
              })),
            })),
          })),
        })),
        metadata: JSON.parse(receipts[0]?.metadataJson ?? '{}') as PackageMetadata,
      }
    },

    /** Something the user already installed with this content and can still open. */
    async findDuplicate(userId: string, contentDigest: string) {
      const [course] = await db
        .select({ id: courseInstallations.courseId })
        .from(courseInstallations)
        .innerJoin(
          schema.courseAccess,
          and(
            eq(schema.courseAccess.courseId, courseInstallations.courseId),
            eq(schema.courseAccess.userId, userId),
          ),
        )
        .where(
          and(
            eq(courseInstallations.installerUserId, userId),
            eq(courseInstallations.contentDigest, contentDigest),
          ),
        )
        .limit(1)
      if (course) return { kind: 'course' as const, id: course.id }

      const [program] = await db
        .select({ id: programInstallations.programId })
        .from(programInstallations)
        .innerJoin(schema.programs, eq(schema.programs.id, programInstallations.programId))
        .where(
          and(
            eq(programInstallations.installerUserId, userId),
            eq(programInstallations.contentDigest, contentDigest),
            eq(schema.programs.createdByUserId, userId),
          ),
        )
        .limit(1)
      return program ? { kind: 'program' as const, id: program.id } : null
    },

    async findReceipt(userId: string, installId: string): Promise<Receipt | null> {
      const [course] = await db
        .select({
          courseId: courseInstallations.courseId,
          previewDigest: courseInstallations.previewDigest,
          allowDuplicate: courseInstallations.allowDuplicate,
          role: schema.courseAccess.role,
        })
        .from(courseInstallations)
        .leftJoin(
          schema.courseAccess,
          and(
            eq(schema.courseAccess.courseId, courseInstallations.courseId),
            eq(schema.courseAccess.userId, userId),
          ),
        )
        .where(
          and(
            eq(courseInstallations.installerUserId, userId),
            eq(courseInstallations.installId, installId),
          ),
        )
        .limit(1)
      if (course) {
        const { courseId, previewDigest, allowDuplicate, role } = course
        return {
          previewDigest,
          allowDuplicate,
          accessible: role !== null,
          installed: { kind: 'course', courseId },
        }
      }

      const [program] = await db
        .select({
          programId: programInstallations.programId,
          previewDigest: programInstallations.previewDigest,
          allowDuplicate: programInstallations.allowDuplicate,
          createdByUserId: schema.programs.createdByUserId,
        })
        .from(programInstallations)
        .innerJoin(schema.programs, eq(schema.programs.id, programInstallations.programId))
        .where(
          and(
            eq(programInstallations.installerUserId, userId),
            eq(programInstallations.installId, installId),
          ),
        )
        .limit(1)
      if (!program) return null
      const programCourses = await db
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.programId, program.programId))
        .orderBy(asc(courses.position))
      return {
        previewDigest: program.previewDigest,
        allowDuplicate: program.allowDuplicate,
        accessible: program.createdByUserId === userId,
        installed: {
          kind: 'program',
          programId: program.programId,
          courseIds: programCourses.map(({ id }) => id),
        },
      }
    },

    /** Writes everything or nothing. Null when this install or this content is already saved. */
    async install(plan: InstallPlan, receipt: NewReceipt): Promise<Installed | null> {
      const insert = <T extends Parameters<typeof db.insert>[0]>(
        table: T,
        rows: Array<T['$inferInsert']>,
      ) => {
        const size = Math.floor(MAX_BOUND_PARAMS / Object.keys(getTableColumns(table)).length)
        return Array.from({ length: Math.ceil(rows.length / size) }, (_, i) =>
          db.insert(table).values(rows.slice(i * size, (i + 1) * size)),
        )
      }
      const courseIds = plan.courses.map((course) => course.id)
      const installed: Installed = plan.program
        ? { kind: 'program', programId: plan.program.id, courseIds }
        : { kind: 'course', courseId: courseIds[0]! }

      const [first, ...rest] = [
        ...insert(schema.programs, plan.program ? [plan.program] : []),
        ...insert(courses, plan.courses),
        installed.kind === 'program'
          ? db.insert(programInstallations).values({ ...receipt, programId: installed.programId })
          : db.insert(courseInstallations).values({ ...receipt, courseId: installed.courseId }),
        ...insert(schema.courseMembers, plan.members),
        ...insert(courseBriefs, plan.briefs),
        ...insert(modules, plan.modules),
        ...insert(lessons, plan.lessons),
        ...insert(quizzes, plan.quizzes),
        ...insert(quizQuestions, plan.questions),
      ]
      try {
        await db.batch([first!, ...rest])
      } catch (error) {
        if (isUniqueConflict(error)) return null
        throw error
      }
      return installed
    },
  }
}

export type CoursePackageRepository = ReturnType<typeof createCoursePackageRepository>
