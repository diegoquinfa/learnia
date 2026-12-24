import { parsePartialJSON } from '@tanstack/ai/client'
import { z } from 'zod'

const title = z
  .string()
  .trim()
  .min(1)
  .transform((value) => value.slice(0, 200))

const outlineSchema = z.object({
  title,
  description: z
    .string()
    .default('')
    .transform((value) => value.slice(0, 2000)),
  modules: z
    .array(z.object({ title, lessons: z.array(z.object({ title })).max(50) }))
    .min(1)
    .max(50),
})
export type OutlineDraft = z.infer<typeof outlineSchema>

const quizSchema = z.object({
  title,
  questions: z
    .array(
      z
        .object({
          prompt: z.string().trim().min(1),
          options: z.array(z.string().trim().min(1)).min(2).max(6),
          correctIndex: z.number().int().min(0),
          explanation: z.string().default(''),
        })
        .refine((question) => question.correctIndex < question.options.length),
    )
    .min(1)
    .max(50),
})
export type QuizDraft = z.infer<typeof quizSchema>

// Models often wrap JSON in a code fence or a sentence even when told not to.
function parseJson<T>(schema: z.ZodType<T>, text: string): T | null {
  try {
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
    return schema.safeParse(JSON.parse(json)).data ?? null
  } catch {
    return null
  }
}

export const parseOutlineDraft = (text: string) => parseJson(outlineSchema, text)

const streamedTitle = z.object({ title: z.string().catch('') }).catch({ title: '' })
const streamedSchema = z
  .object({
    modules: z.array(
      z
        .object({ title: z.string().catch(''), lessons: z.array(streamedTitle).catch([]) })
        .catch({ title: '', lessons: [] }),
    ),
  })
  .catch({ modules: [] })

/** The modules of an outline that is still being written. */
export const streamedModules = (text: string): OutlineDraft['modules'] =>
  text.includes('{')
    ? streamedSchema.parse(parsePartialJSON(text.slice(text.indexOf('{')))).modules
    : []

export const parseQuizDraft = (text: string) => parseJson(quizSchema, text)

/** Removes a fence around the whole answer; fences inside the lesson stay. */
export function parseLessonDraft(text: string): string {
  const trimmed = text.trim()
  return /^```(?:markdown|md)\r?\n([\s\S]*)\n```$/.exec(trimmed)?.[1] ?? trimmed
}

type MessageLike = {
  role: string
  parts: ReadonlyArray<{ type: string; content?: unknown }>
}

/** The answer of the last run, without what the model said before using its tools. */
export function draftText(messages: readonly MessageLike[]): string {
  const last = messages.at(-1)
  if (last?.role !== 'assistant') return ''
  const lastTool = last.parts.findLastIndex((part) => part.type.startsWith('tool-'))
  return last.parts
    .slice(lastTool + 1)
    .map((part) => (part.type === 'text' && typeof part.content === 'string' ? part.content : ''))
    .join('')
}

const DRAFT_ONLY =
  'This is a draft for the author to review. Do not save, create or update anything. Reply only with the requested output.'

export function outlinePrompt(brief: string): string {
  return [
    'Propose a course outline for the brief below, in the language of the brief.',
    'Between 3 and 8 modules, each with 2 to 6 lessons, ordered from fundamentals to practice. Titles only, without numbering.',
    'Output: one JSON object {"title": string, "description": string, "modules": [{"title": string, "lessons": [{"title": string}]}]}.',
    DRAFT_ONLY,
    `Brief:\n${brief}`,
  ].join('\n\n')
}

export type LessonContext = {
  courseTitle: string
  outline: ReadonlyArray<{ title: string; lessons: ReadonlyArray<{ title: string }> }>
  lessonTitle: string
  instructions: string
}

// The API accepts 32,000 characters per message.
const MAX_OUTLINE = 6_000
const MAX_LESSON = 20_000

function context({ courseTitle, outline, lessonTitle, instructions }: LessonContext) {
  const modules = outline
    .map((mod) =>
      [`- ${mod.title}`, ...mod.lessons.map((lesson) => `  - ${lesson.title}`)].join('\n'),
    )
    .join('\n')
    .slice(0, MAX_OUTLINE)
  return [
    `Course: ${courseTitle}\n${modules}`,
    `Lesson: ${lessonTitle}`,
    ...(instructions ? [`Author instructions:\n${instructions}`] : []),
  ].join('\n\n')
}

export function lessonPrompt(lesson: LessonContext): string {
  return [
    'Write this lesson in the language of the course, without repeating what other lessons cover.',
    'Output: Markdown only. Use ## and ### headings, do not repeat the lesson title, and do not include a quiz.',
    DRAFT_ONLY,
    context(lesson),
  ].join('\n\n')
}

export function quizPrompt(lesson: LessonContext, contentMarkdown: string): string {
  return [
    'Write a quiz of 4 to 6 questions that checks understanding of the lesson content below, in its language.',
    'Output: one JSON object {"title": string, "questions": [{"prompt": string, "options": string[] (2 to 6), "correctIndex": number (from 0), "explanation": string}]}. Exactly one option is correct; vary its position.',
    DRAFT_ONLY,
    context(lesson),
    // shortcut: very long lessons are cut, raise it if the API limit grows.
    `Lesson content:\n${contentMarkdown.slice(0, MAX_LESSON)}`,
  ].join('\n\n')
}
