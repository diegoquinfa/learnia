import {
  DomainError,
  ERROR_CODES,
  MAX_FOCUS_SELECTION,
  projectLesson,
  type TutorFocus,
} from '@learnia/domain'
import {
  escapeReferenceTags,
  lessonHeader,
  referenceTitle,
  TUTOR_EVIDENCE_BUDGET,
  type LessonEvidence,
  type LessonEvidenceInput,
} from './tutor-context.policy'

export type FocusedEvidence = LessonEvidence & { locator: TutorFocus }

const ONLY_FOCUS =
  'Only this part of the lesson is shown. Use get_lesson_content only for parts not shown here.'

const splitsPair = (text: string, at: number) =>
  at > 0 &&
  at < text.length &&
  /[\uD800-\uDBFF]/.test(text[at - 1]!) &&
  /[\uDC00-\uDFFF]/.test(text[at]!)

/**
 * Evidence for a focus verified against the authoritative lesson source, never client text.
 * Explicit focus that cannot be verified throws TUTOR_FOCUS_STALE and one that cannot fit
 * throws TUTOR_FOCUS_TOO_LONG, both before inference. A viewport hint is only a hint: when
 * stale or too large it returns null and the caller uses the ordinary lesson evidence.
 */
export function buildFocusedEvidence(
  input: LessonEvidenceInput,
  focus: TutorFocus,
  budget = TUTOR_EVIDENCE_BUDGET,
): FocusedEvidence | null {
  const explicit = focus.kind !== 'viewport'
  const reject = (
    code: typeof ERROR_CODES.TUTOR_FOCUS_STALE | typeof ERROR_CODES.TUTOR_FOCUS_TOO_LONG,
  ) => {
    if (!explicit) return null
    throw new DomainError(code, code === ERROR_CODES.TUTOR_FOCUS_STALE ? 409 : 400)
  }
  const { revision, sections } = projectLesson(input.contentMarkdown)
  const section = focus.revision === revision ? sections[focus.section] : undefined
  if (!section) return reject(ERROR_CODES.TUTOR_FOCUS_STALE)

  const blocks = section.blocks.map(({ markdown }) => escapeReferenceTags(markdown))
  let label = 'Focus: the learner is asking about this section.'
  if (focus.kind === 'selection') {
    const text = section.blocks[focus.block]?.text
    if (
      text == null ||
      focus.end > text.length ||
      splitsPair(text, focus.start) ||
      splitsPair(text, focus.end)
    ) {
      return reject(ERROR_CODES.TUTOR_FOCUS_STALE)
    }
    if (focus.end - focus.start > MAX_FOCUS_SELECTION)
      return reject(ERROR_CODES.TUTOR_FOCUS_TOO_LONG)
    // Escape each piece, so lesson text cannot forge or close the selection tags.
    const [before, selected, after] = [
      text.slice(0, focus.start),
      text.slice(focus.start, focus.end),
      text.slice(focus.end),
    ].map(escapeReferenceTags)
    blocks[focus.block] = `${before}<selected>${selected}</selected>${after}`
    label = 'Focus: the learner selected the text inside <selected> tags.'
  }

  const prefix = [
    lessonHeader(input),
    label,
    `Section: ${section.heading === null ? 'Introduction' : referenceTitle(section.heading)}`,
  ].join('\n')
  let text = `${prefix}\n${blocks.join('\n\n')}\n${ONLY_FOCUS}`
  // A long section keeps the selected paragraph rather than cutting the selection.
  if (text.length > budget && focus.kind === 'selection') {
    text = `${prefix}\n${blocks[focus.block]}\n${ONLY_FOCUS}`
  }
  if (text.length > budget) return reject(ERROR_CODES.TUTOR_FOCUS_TOO_LONG)
  return { text, truncated: false, empty: false, locator: focus }
}
