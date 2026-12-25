import { DRAFT_ONLY, MAX_BRIEF, MAX_OBJECTIVE, parseJsonDraft } from '@learnia/domain'
import { parsePartialJSON } from '@tanstack/ai/client'
import { z } from 'zod'

const title = z
  .string()
  .trim()
  .min(1)
  .transform((value) => value.slice(0, 200))

const objective = z
  .string()
  .trim()
  .catch('')
  .transform((value) => value.slice(0, MAX_OBJECTIVE))

const outlineSchema = z.object({
  title,
  description: z
    .string()
    .default('')
    .transform((value) => value.slice(0, 2000)),
  modules: z
    .array(z.object({ title, lessons: z.array(z.object({ title, objective })).max(50) }))
    .min(1)
    .max(50),
})
export type OutlineDraft = z.infer<typeof outlineSchema>

export const parseOutlineDraft = (text: string) => parseJsonDraft(outlineSchema, text)

const streamedLesson = z
  .object({ title: z.string().catch(''), objective: z.string().catch('') })
  .catch({ title: '', objective: '' })
const streamedSchema = z
  .object({
    modules: z.array(
      z
        .object({ title: z.string().catch(''), lessons: z.array(streamedLesson).catch([]) })
        .catch({ title: '', lessons: [] }),
    ),
  })
  .catch({ modules: [] })

/** The modules of an outline that is still being written. */
export const streamedModules = (text: string): OutlineDraft['modules'] =>
  text.includes('{')
    ? streamedSchema.parse(parsePartialJSON(text.slice(text.indexOf('{')))).modules
    : []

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

const SIZES = {
  short: '2 or 3 modules, each with 2 or 3 lessons',
  medium: '3 to 5 modules, each with 3 or 4 lessons',
  long: '5 to 8 modules, each with 4 or 5 lessons',
}
export type CourseSize = keyof typeof SIZES

const OUTLINE_FORMAT =
  'Titles without numbering. "objective" is one sentence with what the learner can do after that lesson.\nOutput: one JSON object {"title": string, "description": string, "modules": [{"title": string, "lessons": [{"title": string, "objective": string}]}]}.'

export function outlinePrompt(brief: string, size: CourseSize): string {
  return [
    'Propose a course outline for the brief below, in the language of the brief.',
    `Use ${SIZES[size]}, unless the brief asks for another length. Work back from what the learner should be able to do at the end: every lesson earns its place, builds on the ones before it, and practice comes with theory instead of at the end.`,
    OUTLINE_FORMAT,
    DRAFT_ONLY,
    `Brief:\n${brief.slice(0, MAX_BRIEF)}`,
  ].join('\n\n')
}

export function refinePrompt(brief: string, outline: OutlineDraft, change: string): string {
  return [
    'Change the course outline below as the author asks. Copy everything the request does not affect word for word, and return the whole outline.',
    OUTLINE_FORMAT,
    DRAFT_ONLY,
    ...(brief ? [`Brief:\n${brief.slice(0, MAX_BRIEF)}`] : []),
    `Current outline:\n${JSON.stringify(outline)}`,
    `Requested change:\n${change}`,
  ].join('\n\n')
}
