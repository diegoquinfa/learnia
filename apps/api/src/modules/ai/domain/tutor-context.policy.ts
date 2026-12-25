/** Trial ceiling for lesson evidence added to one tutor turn, labels included. Not a token guarantee. */
export const TUTOR_EVIDENCE_BUDGET = 6000

const TITLE_LIMIT = 200
const OUTLINE_LIMIT = 1500
const EMPTY_LESSON = 'This lesson has no content yet.'
const TRUNCATED =
  '[Lesson content truncated. Use get_lesson_content only for parts not shown here.]'

/** A heading and the Markdown under it. Section 0 is the introduction (heading null). */
export type LessonSection = { heading: string | null; body: string }

export type LessonEvidenceInput = {
  courseTitle: string
  moduleTitle: string | null
  lessonTitle: string
  contentMarkdown: string
}

export type LessonEvidence = { text: string; truncated: boolean; empty: boolean }

/** Neutralize tags that could open or close the reference block or a selection early. */
export const escapeReferenceTags = (text: string) =>
  text.replace(/<(\s*\/?\s*(?:lesson_reference|selected))/gi, '&lt;$1')

/** Split lesson Markdown into sections at ATX headings, ignoring fenced code. */
export function splitLessonSections(markdown: string): LessonSection[] {
  const sections: LessonSection[] = [{ heading: null, body: '' }]
  let fenced = false
  for (const line of markdown.split('\n')) {
    if (/^\s{0,3}(```|~~~)/.test(line)) fenced = !fenced
    const heading = fenced ? null : /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)
    if (heading) sections.push({ heading: heading[1]!, body: '' })
    else sections.at(-1)!.body += `${line}\n`
  }
  return sections.map((section) => ({ ...section, body: section.body.trim() }))
}

const clip = (text: string, limit: number) =>
  text.length <= limit ? text : `${text.slice(0, limit - 1).trimEnd()}…`

/** Cut at the last paragraph, line or word break that fits, so the opening stays readable. */
function cutReadable(text: string, limit: number): string {
  if (text.length <= limit) return text
  const head = text.slice(0, limit)
  for (const separator of ['\n\n', '\n', ' ']) {
    const at = head.lastIndexOf(separator)
    if (at > limit / 2) return head.slice(0, at).trimEnd()
  }
  return head
}

/** Escaped, clipped title, before measuring, so hostile text cannot grow past the budget. */
export const referenceTitle = (text: string) => clip(escapeReferenceTags(text), TITLE_LIMIT)

/** Course, module and lesson lines that open every evidence block. */
export const lessonHeader = (input: LessonEvidenceInput) =>
  [
    `Course: ${referenceTitle(input.courseTitle)}`,
    ...(input.moduleTitle ? [`Module: ${referenceTitle(input.moduleTitle)}`] : []),
    `Lesson: ${referenceTitle(input.lessonTitle)}`,
  ].join('\n')

/**
 * Deterministic cold-start evidence for a lesson: titles, then the full lesson when it
 * fits; otherwise a bounded heading outline and the opening of the lesson.
 */
export function buildLessonEvidence(
  input: LessonEvidenceInput,
  budget = TUTOR_EVIDENCE_BUDGET,
): LessonEvidence {
  const header = lessonHeader(input)
  const content = escapeReferenceTags(input.contentMarkdown.trim())
  if (!content) return { text: `${header}\n${EMPTY_LESSON}`, truncated: false, empty: true }

  const whole = `${header}\nContent:\n${content}`
  if (whole.length <= budget) return { text: whole, truncated: false, empty: false }

  let outline = 'Outline:'
  for (const { heading } of splitLessonSections(content)) {
    if (!heading) continue
    const entry = `\n- ${clip(heading, TITLE_LIMIT)}`
    if (outline.length + entry.length > OUTLINE_LIMIT) break
    outline += entry
  }
  const prefix = `${header}\n${outline === 'Outline:' ? '' : `${outline}\n`}Opening:\n`
  const room = Math.max(0, budget - prefix.length - TRUNCATED.length - 1)
  return {
    text: `${prefix}${cutReadable(content, room)}\n${TRUNCATED}`,
    truncated: true,
    empty: false,
  }
}

/**
 * Put evidence in the most recent learner turn as delimited reference data, keeping the
 * question distinct. Returns a new array, or null when there is no learner turn to carry it.
 */
export function attachLessonReference<T extends { role: string; content: string }>(
  messages: readonly T[],
  evidence: string,
): T[] | null {
  const index = messages.findLastIndex((message) => message.role === 'user')
  if (index === -1) return null
  const turn = messages[index]!
  return messages.with(index, {
    ...turn,
    content: `<lesson_reference>\n${evidence}\n</lesson_reference>\n\nLearner message:\n${turn.content}`,
  })
}
