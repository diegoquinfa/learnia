import type { LessonProjection, TutorFocus } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'

const focusKey = (focus: TutorFocus) =>
  JSON.stringify(
    focus.kind === 'selection'
      ? [focus.kind, focus.revision, focus.section, focus.block, focus.start, focus.end]
      : [focus.kind, focus.revision, focus.section],
  )

/** Whether two focuses point at the same passage, whatever their key order. */
export function sameFocus(a: TutorFocus, b: TutorFocus): boolean {
  return focusKey(a) === focusKey(b)
}

/**
 * What a focus points at in the lesson on screen: the selected text or the section heading.
 * Null when that lesson can no longer resolve it, so no stale passage is named or jumped to.
 */
export function focusLabel(
  projection: LessonProjection | undefined,
  focus: TutorFocus,
): string | null {
  if (projection?.revision !== focus.revision) return null
  const section = projection.sections[focus.section]
  if (!section) return null
  if (focus.kind !== 'selection') return section.heading ?? m.learning_tutor_source_intro()
  const text = section.blocks[focus.block]?.text
  return text != null && focus.end <= text.length ? text.slice(focus.start, focus.end) : null
}
