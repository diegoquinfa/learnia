import {
  and,
  asc,
  createDb,
  eq,
  getTableColumns,
  isNotNull,
  or,
  schema,
  sql,
  type D1Binding,
} from '@learnia/db'
import type { InstallPlan, PackageMetadata, SourceCourse } from '@learnia/domain'

type Kind = 'course' | 'program'
export type Installed =
  | { kind: 'course'; courseId: string }
  | { kind: 'program'; programId: string; courseIds: string[] }
export type Receipt = {
  previewDigest: string
  allowDuplicate: boolean
  /** Null when the user can no longer open it. */
  installed: Installed | null
}
type NewReceipt = Omit<
  typeof schema.packageInstallations.$inferInsert,
  'courseId' | 'programId' | 'programCourseIdsJson'
>

const MAX_BOUND_PARAMS = 100

/** D1 reports a broken constraint only in the message, which Drizzle keeps in `cause`. */
const isInstallConflict = (error: unknown): boolean =>
  error instanceof Error &&
  (/UNIQUE constraint failed|NOT NULL constraint failed: package_installations\.install_id/.test(
    error.message,
  ) ||
    isInstallConflict(error.cause))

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
  const { packageInstallations: receipts, courseAccess, programs } = schema

  /** Receipts, with their course or program only while the user can still open it. */
  const selectReceipts = (userId: string) =>
    db
      .select({
        previewDigest: receipts.previewDigest,
        allowDuplicate: receipts.allowDuplicate,
        openCourseId: courseAccess.courseId,
        openProgramId: programs.id,
        programCourseIdsJson: receipts.programCourseIdsJson,
      })
      .from(receipts)
      .leftJoin(
        courseAccess,
        and(eq(courseAccess.courseId, receipts.courseId), eq(courseAccess.userId, userId)),
      )
      .leftJoin(
        programs,
        and(eq(programs.id, receipts.programId), eq(programs.createdByUserId, userId)),
      )

  const selectDuplicate = (userId: string, contentDigest: string) =>
    selectReceipts(userId)
      .where(
        and(
          eq(receipts.installerUserId, userId),
          eq(receipts.contentDigest, contentDigest),
          or(isNotNull(courseAccess.courseId), isNotNull(programs.id)),
        ),
      )
      .limit(1)

  return {
    /** The saved content of a course, or of every course of a program, in order. */
    async loadSource(
      kind: Kind,
      id: string,
    ): Promise<{ courses: SourceCourse[]; metadata: PackageMetadata }> {
      const selected = kind === 'course' ? eq(courses.id, id) : eq(courses.programId, id)
      // One batch, so the file never mixes two versions of the content.
      const [courseRows, moduleRows, lessonRows, quizRows, questionRows, receiptRows] =
        await db.batch([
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
            ),
        ])

      const [receipt] = receiptRows
      const metadata = JSON.parse(receipt?.metadataJson ?? '{}') as PackageMetadata
      if (kind === 'course' && !receipt?.courseId) {
        // It came inside a program: these two name the program.
        delete metadata.packageId
        delete metadata.release
      }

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
        metadata,
      }
    },

    /** Something the user already installed with this content and can still open. */
    async findDuplicate(userId: string, contentDigest: string) {
      const [row] = await selectDuplicate(userId, contentDigest)
      if (row?.openCourseId) return { kind: 'course' as const, id: row.openCourseId }
      if (row?.openProgramId) return { kind: 'program' as const, id: row.openProgramId }
      return null
    },

    async findReceipt(userId: string, installId: string): Promise<Receipt | null> {
      const [row] = await selectReceipts(userId)
        .where(and(eq(receipts.installerUserId, userId), eq(receipts.installId, installId)))
        .limit(1)
      if (!row) return null
      const { previewDigest, allowDuplicate, openCourseId, openProgramId, programCourseIdsJson } =
        row
      if (openCourseId) {
        return {
          previewDigest,
          allowDuplicate,
          installed: { kind: 'course', courseId: openCourseId },
        }
      }
      if (!openProgramId) return { previewDigest, allowDuplicate, installed: null }
      return {
        previewDigest,
        allowDuplicate,
        installed: {
          kind: 'program',
          programId: openProgramId,
          courseIds: JSON.parse(programCourseIdsJson ?? '[]') as string[],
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
        ...insert(programs, plan.program ? [plan.program] : []),
        ...insert(courses, plan.courses),
        db.insert(receipts).values({
          ...receipt,
          // Looked up again in the same transaction: a null ID undoes an unconfirmed duplicate.
          installId: receipt.allowDuplicate
            ? receipt.installId
            : sql`CASE WHEN EXISTS ${selectDuplicate(receipt.installerUserId, receipt.contentDigest)} THEN NULL ELSE ${receipt.installId} END`,
          ...(installed.kind === 'program'
            ? { programId: installed.programId, programCourseIdsJson: JSON.stringify(courseIds) }
            : { courseId: installed.courseId }),
        }),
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
        if (isInstallConflict(error)) return null
        throw error
      }
      return installed
    },
  }
}

export type CoursePackageRepository = ReturnType<typeof createCoursePackageRepository>
