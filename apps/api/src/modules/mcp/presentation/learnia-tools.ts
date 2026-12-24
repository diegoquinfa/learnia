import type { D1Binding } from '@learnia/db'
import {
  canEditCourse,
  DomainError,
  ERROR_CODES,
  type InstanceRole,
} from '@learnia/domain'
import { toolDefinition } from '@tanstack/ai'
import { z } from 'zod'
import {
  assertCanCreateCourse,
  assertCanEditCourse,
  assertCanReadCourse,
} from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import {
  courseIdParamSchema,
  createCourseBodySchema,
  createLessonBodySchema,
  updateLessonBodySchema,
  createModuleBodySchema,
  lessonIdParamSchema,
  moduleIdParamSchema,
  upsertQuizBodySchema,
} from '../../courses/presentation/course.schemas'
import {
  buildStoredAttemptResults,
  computeCourseProgress,
  gradeQuizSubmission,
} from '../../learning/domain/learning.policy'
import { createLearningRepository } from '../../learning/infrastructure/learning.repository'
import {
  setLessonProgressBodySchema,
  submitQuizAttemptBodySchema,
  upsertLessonNoteBodySchema,
} from '../../learning/presentation/learning.schemas'
import { createProgramTools } from './program-tools'
import { parseToolInput } from './tool-input'

const emptyInputSchema = z.object({})
const submitQuizAttemptInputSchema = lessonIdParamSchema.extend(
  submitQuizAttemptBodySchema.shape,
)
const markLessonCompletedInputSchema = lessonIdParamSchema.extend({
  completed: setLessonProgressBodySchema.shape.completed.default(true),
})
const saveLessonNoteInputSchema = lessonIdParamSchema.extend(
  upsertLessonNoteBodySchema.shape,
)
const createCourseInputSchema = createCourseBodySchema.pick({
  title: true,
  description: true,
})
const upsertModuleInputSchema = courseIdParamSchema
  .extend(createModuleBodySchema.shape)
  .extend({ moduleId: moduleIdParamSchema.shape.moduleId.optional() })
const upsertLessonInputSchema = moduleIdParamSchema
  .extend(createLessonBodySchema.shape)
  .extend({
    lessonId: lessonIdParamSchema.shape.lessonId.optional(),
    // No default: an update that does not mention it keeps the one the lesson has.
    objective: updateLessonBodySchema.shape.objective,
  })
const upsertQuizInputSchema = lessonIdParamSchema.extend(
  upsertQuizBodySchema.shape,
)

export type McpActor = {
  id: string
  instanceRole: InstanceRole
}

export function createLearniaTools(params: {
  binding: D1Binding
  actor: McpActor
}) {
  const courseRepo = createCourseRepository(params.binding)
  const learningRepo = createLearningRepository(params.binding)
  const { actor } = params

  const listMyCourses = toolDefinition({
    name: 'list_my_courses',
    description: 'List all courses the authenticated user is enrolled in or owns.',
    inputSchema: emptyInputSchema,
  }).server(async () => {
    const courses = await courseRepo.listCoursesForUser(actor.id)
    return {
      courses: courses.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        myRole: c.myRole,
      })),
    }
  })

  const getCourseOutline = toolDefinition({
    name: 'get_course_outline',
    description: 'Get the ordered modules, lessons, and quiz summaries for a course.',
    inputSchema: courseIdParamSchema,
  }).server(async (rawInput) => {
    const { courseId } = parseToolInput(courseIdParamSchema, rawInput)
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanReadCourse({ actorRole: actor.instanceRole, courseRole })
    const outline = await courseRepo.getCourseOutline(courseId)
    if (!outline) throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    return {
      course: {
        id: outline.course.id,
        title: outline.course.title,
        description: outline.course.description,
      },
      modules: outline.modules.map((m) => ({
        id: m.id,
        title: m.title,
        position: m.position,
        lessons: m.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          position: l.position,
          hasQuiz: Boolean(l.quiz),
        })),
      })),
    }
  })

  const getMyProgress = toolDefinition({
    name: 'get_my_progress',
    description: 'Get completion percentage, completed lessons, and next lesson for a course.',
    inputSchema: courseIdParamSchema,
  }).server(async (rawInput) => {
    const { courseId } = parseToolInput(courseIdParamSchema, rawInput)
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanReadCourse({ actorRole: actor.instanceRole, courseRole })
    const data = await learningRepo.getCourseProgressData(courseId, actor.id)
    return { courseId, ...computeCourseProgress(data) }
  })

  const getNextLesson = toolDefinition({
    name: 'get_next_lesson',
    description: 'Get the next uncompleted lesson in a course for the authenticated user.',
    inputSchema: courseIdParamSchema,
  }).server(async (rawInput) => {
    const { courseId } = parseToolInput(courseIdParamSchema, rawInput)
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanReadCourse({ actorRole: actor.instanceRole, courseRole })
    const data = await learningRepo.getCourseProgressData(courseId, actor.id)
    const { nextLessonId } = computeCourseProgress(data)
    if (!nextLessonId) return { done: true, lesson: null }
    const detail = await courseRepo.getLessonDetail(courseId, nextLessonId)
    return {
      done: false,
      lesson: detail
        ? {
            id: detail.lesson.id,
            title: detail.lesson.title,
            contentMarkdown: detail.lesson.contentMarkdown,
          }
        : null,
    }
  })

  const getLessonContent = toolDefinition({
    name: 'get_lesson_content',
    description: 'Read a lesson markdown content and its quiz questions.',
    inputSchema: lessonIdParamSchema,
  }).server(async (rawInput) => {
    const { courseId, lessonId } = parseToolInput(lessonIdParamSchema, rawInput)
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanReadCourse({ actorRole: actor.instanceRole, courseRole })
    const detail = await courseRepo.getLessonDetail(courseId, lessonId)
    if (!detail) throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)

    const canSeeAnswers =
      actor.instanceRole === 'super_admin' ||
      (courseRole !== null && canEditCourse(courseRole))

    return {
      id: detail.lesson.id,
      title: detail.lesson.title,
      contentMarkdown: detail.lesson.contentMarkdown,
      quiz: detail.quiz
        ? {
            id: detail.quiz.id,
            title: detail.quiz.title,
            questions: detail.quiz.questions.map((q) => ({
              id: q.id,
              prompt: q.prompt,
              options: q.options,
              ...(canSeeAnswers
                ? { correctIndex: q.correctIndex, explanation: q.explanation }
                : {}),
            })),
          }
        : null,
    }
  })

  const submitQuizAttempt = toolDefinition({
    name: 'submit_quiz_attempt',
    description: 'Submit selected option indices for a lesson quiz and receive score + feedback.',
    inputSchema: submitQuizAttemptInputSchema,
  }).server(async (rawInput) => {
    const { courseId, lessonId, answers } = parseToolInput(
      submitQuizAttemptInputSchema,
      rawInput,
    )
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanReadCourse({ actorRole: actor.instanceRole, courseRole })
    if (!(await learningRepo.lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }
    const quizData = await learningRepo.getQuizWithQuestions(lessonId)
    if (!quizData) throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    const graded = gradeQuizSubmission({
      questions: quizData.questions,
      answers,
    })
    const attempt = await learningRepo.recordQuizAttempt({
      userId: actor.id,
      quizId: quizData.quiz.id,
      score: graded.score,
      maxScore: graded.maxScore,
      answers,
      results: buildStoredAttemptResults(quizData.questions, graded.results),
      now: new Date(),
    })
    return { attemptId: attempt.id, ...graded }
  })

  const markLessonCompleted = toolDefinition({
    name: 'mark_lesson_completed',
    description: 'Mark a lesson as completed or incomplete for the authenticated user.',
    inputSchema: markLessonCompletedInputSchema,
  }).server(async (rawInput) => {
    const { courseId, lessonId, completed } = parseToolInput(
      markLessonCompletedInputSchema,
      rawInput,
    )
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanReadCourse({ actorRole: actor.instanceRole, courseRole })
    if (!(await learningRepo.lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }
    const progress = await learningRepo.setLessonProgress({
      userId: actor.id,
      lessonId,
      completed,
      now: new Date(),
    })
    return { lessonId: progress.lessonId, completed: progress.completed }
  })

  const saveLessonNote = toolDefinition({
    name: 'save_lesson_note',
    description: 'Save a personal markdown note for a lesson.',
    inputSchema: saveLessonNoteInputSchema,
  }).server(async (rawInput) => {
    const { courseId, lessonId, contentMarkdown } = parseToolInput(
      saveLessonNoteInputSchema,
      rawInput,
    )
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanReadCourse({ actorRole: actor.instanceRole, courseRole })
    if (!(await learningRepo.lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }
    const saved = await learningRepo.upsertLessonNote({
      lessonId,
      userId: actor.id,
      contentMarkdown,
      now: new Date(),
    })
    return { lessonId: saved.lessonId, saved: true }
  })

  const createCourse = toolDefinition({
    name: 'create_course',
    description: 'Create a new course (requires creator or super_admin role).',
    inputSchema: createCourseInputSchema,
  }).server(async (rawInput) => {
    const { title, description } = parseToolInput(
      createCourseInputSchema,
      rawInput,
    )
    assertCanCreateCourse(actor.instanceRole)
    const course = await courseRepo.createCourse({
      title,
      description,
      userId: actor.id,
      now: new Date(),
    })
    return { id: course.id, title: course.title, description: course.description }
  })

  const upsertModule = toolDefinition({
    name: 'upsert_module',
    description: 'Create or update a module inside a course (owner/editor/super_admin).',
    inputSchema: upsertModuleInputSchema,
  }).server(async (rawInput) => {
    const { courseId, moduleId, title, position } = parseToolInput(
      upsertModuleInputSchema,
      rawInput,
    )
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanEditCourse({ actorRole: actor.instanceRole, courseRole })
    if (moduleId) {
      const updated = await courseRepo.updateModule(courseId, moduleId, {
        title,
        position,
      })
      if (!updated) throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
      return { id: updated.id, title: updated.title, position: updated.position }
    }
    if (!(await courseRepo.findCourseById(courseId))) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }
    const created = await courseRepo.createModule({
      courseId,
      title,
      position,
      now: new Date(),
    })
    return { id: created.id, title: created.title, position: created.position }
  })

  const upsertLesson = toolDefinition({
    name: 'upsert_lesson',
    description: 'Create or update a lesson inside a module (owner/editor/super_admin).',
    inputSchema: upsertLessonInputSchema,
  }).server(async (rawInput) => {
    const { courseId, moduleId, lessonId, title, objective, contentMarkdown, position } =
      parseToolInput(upsertLessonInputSchema, rawInput)
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanEditCourse({ actorRole: actor.instanceRole, courseRole })
    if (!(await courseRepo.moduleBelongsToCourse(courseId, moduleId))) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }
    if (lessonId) {
      const updated = await courseRepo.updateLesson(
        courseId,
        lessonId,
        { title, objective, contentMarkdown, position },
        new Date(),
      )
      if (!updated) throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
      return { id: updated.id, title: updated.title, position: updated.position }
    }
    const created = await courseRepo.createLesson({
      moduleId,
      title,
      objective,
      contentMarkdown,
      position,
      now: new Date(),
    })
    return { id: created.id, title: created.title, position: created.position }
  })

  const upsertQuiz = toolDefinition({
    name: 'upsert_quiz',
    description: 'Create or replace a lesson quiz with questions (owner/editor/super_admin).',
    inputSchema: upsertQuizInputSchema,
  }).server(async (rawInput) => {
    const { courseId, lessonId, title, questions } = parseToolInput(
      upsertQuizInputSchema,
      rawInput,
    )
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanEditCourse({ actorRole: actor.instanceRole, courseRole })
    const quiz = await courseRepo.upsertLessonQuiz({
      courseId,
      lessonId,
      title,
      questions,
      now: new Date(),
    })
    if (!quiz) throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    return { id: quiz.id, title: quiz.title, questionCount: quiz.questions.length }
  })

  return [
    listMyCourses,
    getCourseOutline,
    getMyProgress,
    getNextLesson,
    getLessonContent,
    submitQuizAttempt,
    markLessonCompleted,
    saveLessonNote,
    createCourse,
    upsertModule,
    upsertLesson,
    upsertQuiz,
    ...createProgramTools(params),
  ] as const
}
