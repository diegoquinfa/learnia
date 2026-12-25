import type { TutorActivityMode } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { Select } from '#/shared/ui/select'
import type { TutorStyle } from '../lib/tutor-request'

const MODES: Array<{ id: TutorActivityMode; label: () => string }> = [
  { id: 'chat', label: () => m.learning_tutor_activity_chat() },
  { id: 'practice', label: () => m.learning_tutor_activity_practice() },
  { id: 'assess', label: () => m.learning_tutor_activity_assess() },
  { id: 'review', label: () => m.learning_tutor_activity_review() },
]

// A quiet chip in the composer footer: the current choice, the rest one tap away.
const chip =
  'label-mono h-7 w-auto gap-1.5 border-line bg-transparent px-2 text-[11px] text-muted-foreground hover:text-ink'

/** In-thread activity selection: the same conversation, a different intent per turn. */
export function TutorActivityBar({
  value,
  onChange,
}: {
  value: TutorActivityMode
  onChange: (value: TutorActivityMode) => void
}) {
  return (
    <Select
      aria-label={m.learning_tutor_activity()}
      className={chip}
      options={MODES.map(({ id, label }) => ({ value: id, label: label() }))}
      value={value}
      onValueChange={onChange}
    />
  )
}

export function StyleToggle({
  value,
  onChange,
}: {
  value: TutorStyle
  onChange: (value: TutorStyle) => void
}) {
  return (
    <Select
      aria-label={m.learning_tutor_style()}
      className={chip}
      options={[
        { value: 'socratic', label: m.learning_tutor_socratic() },
        { value: 'qa', label: m.learning_tutor_qa() },
      ]}
      value={value}
      onValueChange={onChange}
    />
  )
}
