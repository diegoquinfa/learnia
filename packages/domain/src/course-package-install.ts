import { packageCourses, type LearniaPackage } from './course-package'

const id = () => crypto.randomUUID()

/**
 * Every row an install creates, with new ids. The importer owns each course; a program starts
 * without members and a single course stays outside any program.
 */
export function planInstall(pkg: LearniaPackage, { userId, now }: { userId: string; now: Date }) {
  const saved = { createdAt: now, updatedAt: now }
  const program =
    pkg.format === 'learnia.program'
      ? {
          id: id(),
          title: pkg.program.title,
          description: pkg.program.description,
          createdByUserId: userId,
          ...saved,
        }
      : null

  const courses = packageCourses(pkg).map((source, position) => ({
    source,
    row: {
      id: id(),
      sourceKey: source.key ?? null,
      title: source.title,
      description: source.description,
      coverColor: source.coverColor,
      programId: program?.id ?? null,
      position,
      createdByUserId: userId,
      ...saved,
    },
  }))
  const modules = courses.flatMap((course) =>
    course.source.modules.map((source, position) => ({
      source,
      row: {
        id: id(),
        sourceKey: source.key ?? null,
        courseId: course.row.id,
        title: source.title,
        position,
        createdAt: now,
      },
    })),
  )
  const lessons = modules.flatMap((mod) =>
    mod.source.lessons.map((source, position) => ({
      source,
      row: {
        id: id(),
        sourceKey: source.key ?? null,
        moduleId: mod.row.id,
        title: source.title,
        objective: source.objective ?? '',
        contentMarkdown: source.contentMarkdown,
        position,
        ...saved,
      },
    })),
  )
  const quizzes = lessons.flatMap(({ source: { quiz }, row }) =>
    quiz
      ? [{ source: quiz, row: { id: id(), lessonId: row.id, title: quiz.title, createdAt: now } }]
      : [],
  )

  return {
    program,
    courses: courses.map(({ row }) => row),
    members: courses.map(({ row }) => ({
      courseId: row.id,
      userId,
      role: 'owner' as const,
      canInvite: false,
      joinedAt: now,
    })),
    briefs: courses.flatMap(({ source, row }) =>
      source.brief ? [{ courseId: row.id, brief: source.brief, updatedAt: now }] : [],
    ),
    modules: modules.map(({ row }) => row),
    lessons: lessons.map(({ row }) => row),
    quizzes: quizzes.map(({ row }) => row),
    questions: quizzes.flatMap((quiz) =>
      quiz.source.questions.map(({ options, ...question }, position) => ({
        id: id(),
        quizId: quiz.row.id,
        ...question,
        optionsJson: JSON.stringify(options),
        position,
      })),
    ),
  }
}

export type InstallPlan = ReturnType<typeof planInstall>
