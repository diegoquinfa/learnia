import { z } from 'zod'

/** What the author told the AI about the course. Longer briefs are rejected by the API. */
export const MAX_BRIEF = 5_000
export const MAX_OBJECTIVE = 500

const quizSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1)
    .transform((value) => value.slice(0, 200)),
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

/** Models often wrap JSON in a code fence or a sentence even when told not to. */
export function parseJsonDraft<T>(schema: z.ZodType<T>, text: string): T | null {
  try {
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
    return schema.safeParse(JSON.parse(json)).data ?? null
  } catch {
    return null
  }
}

export const parseQuizDraft = (text: string) => parseJsonDraft(quizSchema, text)

/** Removes a fence around the whole answer; fences inside the lesson stay. */
export function parseLessonDraft(text: string): string {
  const trimmed = text.trim()
  return /^```(?:markdown|md)\r?\n([\s\S]*)\n```$/.exec(trimmed)?.[1] ?? trimmed
}

export const DRAFT_ONLY =
  'This is a draft for the author to review. Do not save, create or update anything. Reply only with the requested output.'

type OutlineLesson = { title: string; objective?: string }

/** The outline as an indented list, with what each lesson is for. */
export const outlineText = (
  outline: ReadonlyArray<{ title: string; lessons: readonly OutlineLesson[] }>,
) =>
  outline
    .map((mod) =>
      [
        `- ${mod.title}`,
        ...mod.lessons.map(
          ({ title, objective }) => `  - ${title}${objective ? `: ${objective}` : ''}`,
        ),
      ].join('\n'),
    )
    .join('\n')

export type LessonContext = {
  courseTitle: string
  brief?: string
  outline: ReadonlyArray<{ title: string; lessons: readonly OutlineLesson[] }>
  lessonTitle: string
  objective?: string
  instructions?: string
}

// The API accepts 32,000 characters per message: these leave room for the rest of each prompt.
const LESSON_OUTLINE_LIMIT = 12_000
const QUIZ_OUTLINE_LIMIT = 5_000
const QUIZ_CONTENT_LIMIT = 18_000

function context(lesson: LessonContext, outlineLimit: number) {
  const { courseTitle, brief, outline, lessonTitle, objective, instructions } = lesson
  return [
    ...(brief ? [`Course brief from the author:\n${brief.slice(0, MAX_BRIEF)}`] : []),
    `Course: ${courseTitle}\n${outlineText(outline).slice(0, outlineLimit)}`,
    `Lesson: ${lessonTitle}${objective ? `\nObjective: ${objective}` : ''}`,
    ...(instructions ? [`Author instructions:\n${instructions}`] : []),
  ].join('\n\n')
}

export function lessonPrompt(lesson: LessonContext): string {
  return [
    'Write this lesson in the language of the course, without repeating what other lessons cover.',
    'Teach towards the objective, at the level and for the audience of the brief. Build on earlier lessons, explain each idea with a concrete example, and close with a short recap. Aim for 600 to 1,200 words unless the author asks for something else.',
    'Output: Markdown only. Use ## and ### headings, do not repeat the lesson title, and do not include a quiz.',
    DRAFT_ONLY,
    context(lesson, LESSON_OUTLINE_LIMIT),
  ].join('\n\n')
}

export function quizPrompt(lesson: LessonContext, contentMarkdown: string): string {
  return [
    'Write a quiz of 4 to 6 questions that checks whether the learner reached the objective, using only the lesson content below, in its language. Prefer applying ideas over recalling words, and make wrong options plausible.',
    'Output: one JSON object {"title": string, "questions": [{"prompt": string, "options": string[] (2 to 6), "correctIndex": number (from 0), "explanation": string}]}. Exactly one option is correct; vary its position.',
    DRAFT_ONLY,
    context(lesson, QUIZ_OUTLINE_LIMIT),
    // shortcut: very long lessons are cut, raise it if the API limit grows.
    `Lesson content:\n${contentMarkdown.slice(0, QUIZ_CONTENT_LIMIT)}`,
  ].join('\n\n')
}
