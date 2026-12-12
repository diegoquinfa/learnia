import { ERROR_CODES, type LessonProjection, type TutorFocus } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { XIcon } from 'lucide-react'
import { Button } from '#/shared/ui/button'
import { focusLabel } from '../lib/tutor-focus'

const FOCUS_ERRORS = new Set<string>([
  ERROR_CODES.TUTOR_FOCUS_STALE,
  ERROR_CODES.TUTOR_FOCUS_TOO_LONG,
])

/** A passage the server refused: the turn needs a reselected passage, not a retry. */
export const isFocusError = (error: unknown) =>
  error instanceof Error && FOCUS_ERRORS.has(error.message)

/** A selection as a quote, a section by its heading; null when the lesson no longer has it. */
export function focusText(projection: LessonProjection | undefined, focus: TutorFocus) {
  const label = focusLabel(projection, focus)
  if (label === null) return null
  return focus.kind === 'selection' ? `“${label}”` : m.learning_tutor_source_section({ label })
}

/** The passage the next question is about; removing it detaches the passage. */
export function FocusChip({ text, onRemove }: { text: string | null; onRemove: () => void }) {
  return (
    <div
      role="group"
      aria-label={m.learning_tutor_source_attached()}
      className="flex items-start justify-between gap-3 border border-line-strong py-1 pl-3"
    >
      <p className="line-clamp-2 py-1 text-sm break-words text-soft">
        {text ?? m.learning_tutor_source_stale()}
      </p>
      <Button variant="ghost" size="sm" onClick={onRemove}>
        <XIcon aria-hidden />
        <span className="sr-only">{m.learning_tutor_source_remove()}</span>
      </Button>
    </div>
  )
}

/** The verified passage a turn used. It names its input; it does not prove the answer. */
export function PassageUsed({
  label,
  onJump,
}: {
  label: string | null
  onJump: (() => void) | undefined
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        variant="outline"
        size="sm"
        className="h-auto max-w-full py-2 text-left whitespace-normal"
        disabled={label === null || !onJump}
        onClick={onJump}
      >
        {m.learning_tutor_source_used()}
        {label === null ? null : ` · ${label}`}
        <span aria-hidden>↗</span>
        <span className="sr-only">{m.learning_tutor_source_jump()}</span>
      </Button>
      {label === null ? (
        <p className="text-sm text-muted-foreground">{m.learning_tutor_source_stale()}</p>
      ) : null}
    </div>
  )
}
