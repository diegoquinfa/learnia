import { m } from '@learnia/i18n/messages'
import { useMutation } from '@tanstack/react-query'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { focusStatic } from '#/shared/ui/focus'
import type { LessonDraft } from '../api/writing.queries'

/** What to do with a lesson written in the background. The page shows its text. */
export function WrittenDraft({
  draft,
  hasQuiz,
  replaces,
  onUse,
  onDiscard,
}: {
  draft: LessonDraft
  /** The lesson already has a quiz, which stays. */
  hasQuiz: boolean
  /** The lesson already has a text. */
  replaces: boolean
  onUse: () => void
  onDiscard: () => Promise<void>
}) {
  const discard = useMutation({ mutationFn: onDiscard })
  return (
    <>
      <p className="text-muted-foreground">
        {m.writer_lesson_ready()}{' '}
        {hasQuiz
          ? m.writer_lesson_quiz_kept()
          : draft.quiz
            ? m.writer_lesson_quiz()
            : m.writer_lesson_no_quiz()}
      </p>
      {discard.isError ? <InlineError error={discard.error} /> : null}
      <div className="flex w-full flex-wrap gap-3">
        <Button
          className="h-auto min-h-11 w-full py-2 whitespace-normal"
          disabled={discard.isPending}
          onClick={(event) => {
            focusStatic(event.currentTarget.closest('section'))
            onUse()
          }}
        >
          {replaces ? m.studio_ai_replace_content() : m.studio_ai_use()}
        </Button>
        <Button
          variant="outline"
          className="w-full"
          disabled={discard.isPending}
          onClick={(event) => {
            focusStatic(event.currentTarget.closest('section'))
            discard.mutate()
          }}
        >
          {m.studio_ai_discard()}
        </Button>
      </div>
    </>
  )
}
