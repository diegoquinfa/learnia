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

const reviewSchema = z.object({
  edits: z.array(z.object({ find: z.string(), replace: z.string() })),
})
export type LessonEdit = z.infer<typeof reviewSchema>['edits'][number]

/** The corrections of a review: empty when it found nothing, null when it cannot be read. */
export const parseReview = (text: string) => parseJsonDraft(reviewSchema, text)?.edits ?? null

/** Applies each correction whose text appears exactly once. The others are ambiguous or invented. */
export function applyEdits(contentMarkdown: string, edits: readonly LessonEdit[]): string {
  const edited = edits.reduce(
    (text, { find, replace }) =>
      find && text.split(find).length === 2 ? text.replace(find, () => replace) : text,
    contentMarkdown,
  )
  return edited.trim() ? edited : contentMarkdown
}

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

/** Only the background writer sends it, so the API message limit does not apply. */
export function reviewPrompt(lesson: LessonContext, contentMarkdown: string): string {
  return [
    'Review this lesson as an expert in its subject and a demanding editor, before its author reads it. Check every statement, example, note, exercise and answer one by one.',
    `Correct only real problems:
- Something false, including what is said about another language, or something called wrong that experts accept in some variety, register or context.
- An example that does not show the rule it illustrates, or that contradicts the lesson or itself.
- An exercise whose answer is wrong, or that has other valid answers the key does not accept.
- Something the brief asks of every lesson, or the objective needs, that is missing: write it.
Leave style alone, and change as little as possible.`,
    'Output: one JSON object {"edits": [{"problem": string, "find": string, "replace": string}]}. "find" is copied exactly from the lesson, Markdown included, and long enough to appear only once. "replace" is the text that takes its place, in the language of the lesson. To add something, find the heading that goes after it and replace it with the new text and that same heading. Without problems, {"edits": []}.',
    DRAFT_ONLY,
    context(lesson, QUIZ_OUTLINE_LIMIT),
    `Lesson content:\n${contentMarkdown}`,
  ].join('\n\n')
}

export function quizPrompt(lesson: LessonContext, contentMarkdown: string): string {
  return [
    'Write a quiz of 4 to 6 questions that checks whether the learner reached the objective, using only the ideas of the lesson content below, in its language.',
    'Each question applies an idea to a situation that is not in the lesson: do not reuse its examples, sentences, names or exercises. Make wrong options plausible, based on mistakes a learner would make.',
    'Exactly one option is right. Check each of the others: if an expert would accept it in some variety, register or context, replace it.',
    'Output: one JSON object {"title": string, "questions": [{"prompt": string, "options": string[] (2 to 6), "correctIndex": number (from 0), "explanation": string}]}. Vary the position of the right option.',
    DRAFT_ONLY,
    context(lesson, QUIZ_OUTLINE_LIMIT),
    // shortcut: very long lessons are cut, raise it if the API limit grows.
    `Lesson content:\n${contentMarkdown.slice(0, QUIZ_CONTENT_LIMIT)}`,
  ].join('\n\n')
}
