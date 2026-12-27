import {
  DomainError,
  ERROR_CODES,
  applyEdits,
  lessonPrompt,
  parseLessonDraft,
  parseQuizDraft,
  parseReview,
  quizPrompt,
  reviewPrompt,
  type LessonContext,
} from '@learnia/domain'
import { chat } from '@tanstack/ai'
import type { ApiBindings, CourseWriterParams } from '../../../shared/types'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { buildAiSystemPrompts } from '../domain/ai-prompt.policy'
import { extractUsageFromChunks } from '../domain/ai-usage.policy'
import { createAiTextAdapter } from '../infrastructure/ai-adapter.factory'
import { AiUsageRepository } from '../infrastructure/ai-usage.repository'
import { createLessonDraftRepository } from '../infrastructure/lesson-draft.repository'
import { isOpenCodeGo, openCodeGoSessionId } from '../infrastructure/opencode-go'
import { resolveAiProviderConfig } from './resolve-ai-provider'

type StepConfig = {
  retries: { limit: number; delay: '30 seconds'; backoff: 'exponential' }
  timeout: '10 minutes'
}

/** The part of a Workflow step this needs: its result is stored, so a finished one never repeats. */
export type WriterStep = {
  do: (name: string, config: StepConfig, callback: () => Promise<boolean>) => Promise<boolean>
}

// The waits (30, 60 and 120 seconds) outlast the usual per-minute limits of the providers.
const CONFIG: StepConfig = {
  retries: { limit: 3, delay: '30 seconds', backoff: 'exponential' },
  timeout: '10 minutes',
}

/** A wrong key or model fails the same way every time. Timeouts (408) and limits (429) pass. */
const isPermanent = (error: unknown) =>
  (error instanceof DomainError && error.code === ERROR_CODES.AI_NOT_CONFIGURED) ||
  // The provider clients put the HTTP status in the code, or before the message.
  [(error as { code?: unknown }).code, (error as Error).message].some((text) =>
    /^4(?!08|29)\d\d\b/.test(String(text)),
  )

/**
 * Writes the drafts of one run: each lesson, its review and its quiz are a step. A lesson that fails
 * does not stop the rest, one whose review fails stays as written, and one whose quiz fails is
 * ready without it.
 */
export async function writeLessonDrafts(
  env: ApiBindings,
  { userId, courseId, lessonIds }: CourseWriterParams,
  runId: string,
  step: WriterStep,
): Promise<void> {
  if (!env.DB) throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
  const drafts = createLessonDraftRepository(env.DB)
  const courses = createCourseRepository(env.DB)

  async function contextOf(lessonId: string): Promise<LessonContext | null> {
    const [outline, brief] = await Promise.all([
      courses.getCourseOutline(courseId),
      courses.getBrief(courseId),
    ])
    const lesson = outline?.modules.flatMap((mod) => mod.lessons).find(({ id }) => id === lessonId)
    if (!outline || !lesson) return null
    return {
      courseTitle: outline.course.title,
      brief,
      outline: outline.modules,
      lessonTitle: lesson.title,
      objective: lesson.objective,
    }
  }

  /** The key is read here, in the step that uses it: Workflows stores its parameters and results. */
  async function ask(prompt: string, lessonId: string): Promise<string> {
    const provider = await resolveAiProviderConfig(env, userId)
    if (!provider) throw new DomainError(ERROR_CODES.AI_NOT_CONFIGURED, 400)
    const goSessionId = isOpenCodeGo(provider.provider, provider.baseUrl)
      ? await openCodeGoSessionId(userId, runId, ['writer', courseId])
      : undefined
    const { text, chunks } = await chat({
      adapter: createAiTextAdapter(provider, goSessionId),
      threadId: runId,
      systemPrompts: buildAiSystemPrompts({ mode: 'author' }),
      messages: [{ role: 'user', content: prompt }],
      stream: false,
    })
    if (env.DB) {
      await new AiUsageRepository(env.DB)
        .recordUsage({
          userId,
          keySource: provider.source,
          provider: provider.provider,
          model: provider.model,
          feature: 'course_writing',
          courseId,
          lessonId,
          usage: extractUsageFromChunks(chunks),
        })
        .catch(() => {})
    }
    const cut = chunks.some(
      (chunk) => chunk.type === 'RUN_FINISHED' && chunk.finishReason === 'length',
    )
    if (cut) throw new Error('The answer reached the output limit of the model')
    return text
  }

  async function writeLesson(lessonId: string): Promise<boolean> {
    if (!(await drafts.advance(runId, lessonId, { status: 'writing' }))) return false
    const context = await contextOf(lessonId)
    if (!context) return false
    const contentMarkdown = parseLessonDraft(await ask(lessonPrompt(context), lessonId))
    if (!contentMarkdown) throw new Error('The model returned an empty lesson')
    return drafts.advance(runId, lessonId, { contentMarkdown })
  }

  /** What a later step needs of a lesson this run wrote, or null once it is no longer its own. */
  async function writtenLesson(lessonId: string) {
    const draft = await drafts.find(courseId, lessonId)
    const context = await contextOf(lessonId)
    if (!draft || !context || draft.runId !== runId || draft.status !== 'writing') return null
    return { context, contentMarkdown: draft.contentMarkdown }
  }

  async function reviewLesson(lessonId: string): Promise<boolean> {
    const lesson = await writtenLesson(lessonId)
    if (!lesson) return false
    const edits = parseReview(
      await ask(reviewPrompt(lesson.context, lesson.contentMarkdown), lessonId),
    )
    if (!edits) throw new Error('The model did not return a valid review')
    const contentMarkdown = applyEdits(lesson.contentMarkdown, edits)
    return drafts.advance(runId, lessonId, { contentMarkdown })
  }

  async function writeQuiz(lessonId: string): Promise<boolean> {
    const lesson = await writtenLesson(lessonId)
    if (!lesson) return false
    const quiz = parseQuizDraft(
      await ask(quizPrompt(lesson.context, lesson.contentMarkdown), lessonId),
    )
    if (!quiz) throw new Error('The model did not return a valid quiz')
    return drafts.advance(runId, lessonId, { quiz, status: 'ready' })
  }

  /** Throwing makes the Workflow retry, so what no retry can fix closes the draft instead. */
  const once = (lessonId: string, write: (lessonId: string) => Promise<boolean>) => async () => {
    try {
      return await write(lessonId)
    } catch (error) {
      if (!isPermanent(error)) throw error
      console.error(error)
      await drafts.settle(runId, lessonId)
      return false
    }
  }

  for (const lessonId of lessonIds) {
    try {
      const written = await step.do(`lesson ${lessonId}`, CONFIG, once(lessonId, writeLesson))
      if (!written) continue
      // Without its review the lesson is still usable, so the quiz goes on.
      await step.do(`review ${lessonId}`, CONFIG, once(lessonId, reviewLesson)).catch(console.error)
      await step.do(`quiz ${lessonId}`, CONFIG, once(lessonId, writeQuiz))
    } catch {
      // The Workflow keeps the error of the step; the author only needs to know which one failed.
      await step.do(`close ${lessonId}`, CONFIG, async () => {
        await drafts.settle(runId, lessonId)
        return true
      })
    }
  }
}
