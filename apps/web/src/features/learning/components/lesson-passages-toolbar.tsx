import type { LessonProjection, TutorFocus } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { Button } from '#/shared/ui/button'
import type { PassagePick } from '../hooks/use-lesson-selection'

export type PassageAction = 'explain' | 'example' | 'ask'

export const PASSAGE_ACTIONS = [
  ['explain', () => m.learning_passage_explain()],
  ['example', () => m.learning_passage_example()],
  ['ask', () => m.learning_passage_ask()],
] as const

/** Actions for a deliberate selection; Note works with or without AI or a focus. */
export function PassageToolbar({
  pick,
  projection,
  available,
  onAction,
  onNote,
}: {
  pick: PassagePick
  projection: LessonProjection
  available: boolean
  onAction: (action: PassageAction, focus: TutorFocus) => void
  onNote: (quote: string) => void
}) {
  const { focus } = pick
  return (
    <div
      role="toolbar"
      aria-label={m.learning_passage_actions()}
      // Above the selection from md, below its paragraph on phones; never over the text.
      style={{ '--above': `${pick.above}px`, '--below': `${pick.below}px` } as never}
      className="absolute left-0 z-10 mt-2 flex max-w-full flex-wrap items-center gap-1 border border-line-strong bg-raised p-1 top-(--below) md:-mt-2 md:top-(--above) md:-translate-y-full"
      // Keeps the selection while a button is pressed.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
    >
      {pick.tooLong ? (
        <p role="status" className="w-full px-2 pt-1 text-sm text-soft">
          {m.learning_passage_too_long()}
        </p>
      ) : null}
      {focus && !pick.exact ? (
        <span className="label-mono px-2 text-muted-foreground">
          {m.learning_passage_section({
            heading: projection.sections[focus.section]?.heading ?? m.learning_passage_intro(),
          })}
        </span>
      ) : null}
      {PASSAGE_ACTIONS.map(([action, label]) => (
        <Button
          key={action}
          variant="ghost"
          size="sm"
          disabled={!available || !focus}
          onClick={() => focus && onAction(action, focus)}
        >
          {label()}
        </Button>
      ))}
      <Button variant="ghost" size="sm" onClick={() => onNote(pick.quote)}>
        {m.learning_passage_note()}
      </Button>
    </div>
  )
}
