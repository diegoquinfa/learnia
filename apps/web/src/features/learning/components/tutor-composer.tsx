import type { LessonProjection, TutorActivityMode, TutorFocus } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { ArrowUpIcon, SquareIcon } from 'lucide-react'
import type { ComponentProps, RefObject } from 'react'
import { Button } from '#/shared/ui/button'
import { Field } from '#/shared/ui/field'
import { Textarea } from '#/shared/ui/input'
import { MAX_MESSAGE_LENGTH, type TutorStyle } from '../lib/tutor-request'
import { StyleToggle, TutorActivityBar } from './tutor-activity-bar'
import { TutorThreadAlerts } from './tutor-panel-thread'
import { FocusChip, focusText } from './tutor-source'

/** The tutor's bottom bar: notices, activity mode, the attached passage and the question box. */
export function TutorComposer({
  composer,
  input,
  onInput,
  onSend,
  isLoading,
  onStop,
  tutorStyle,
  onStyle,
  activityMode,
  onActivityMode,
  attached,
  onDetach,
  offer,
  onAttachOffer,
  viewport,
  projection,
  reading,
  thread,
}: {
  composer: RefObject<HTMLTextAreaElement | null>
  input: string
  onInput: (value: string) => void
  onSend: () => void
  isLoading: boolean
  onStop: () => void
  tutorStyle: TutorStyle
  onStyle: (style: TutorStyle) => void
  activityMode: TutorActivityMode
  onActivityMode: (mode: TutorActivityMode) => void
  attached: TutorFocus | null
  onDetach: () => void
  offer: TutorFocus | null
  onAttachOffer: () => void
  viewport?: TutorFocus
  projection?: LessonProjection
  /** The transcript while the learner reads an earlier answer. */
  reading: HTMLElement | null
  thread: ComponentProps<typeof TutorThreadAlerts>['thread']
}) {
  return (
    <form
      className="relative -mx-4 flex flex-col gap-2.5 border-t border-line px-4 pt-3 sm:-mx-5 sm:px-5"
      onSubmit={(event) => {
        event.preventDefault()
        onSend()
      }}
    >
      {reading?.isConnected ? (
        <Button
          variant="outline"
          size="sm"
          className="absolute -top-12 left-1/2 -translate-x-1/2 bg-raised"
          onClick={() => reading.scrollTo({ top: 0 })}
        >
          {m.learning_tutor_latest()}
        </Button>
      ) : null}
      <TutorThreadAlerts thread={thread} />
      {offer ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground"
        >
          <span>{m.learning_tutor_source_offer()}</span>
          <Button variant="outline" size="sm" onClick={onAttachOffer}>
            {m.learning_tutor_source_attach()}
          </Button>
        </div>
      ) : null}
      {attached ? (
        <FocusChip text={focusText(projection, attached)} onRemove={onDetach} />
      ) : viewport && focusText(projection, viewport) ? (
        <p
          className="label-mono truncate text-muted-foreground"
          title={focusText(projection, viewport) ?? undefined}
        >
          <span aria-hidden className="text-signal">
            {'// '}
          </span>
          {focusText(projection, viewport)}
        </p>
      ) : null}
      {/* One composer box: the question, then its mode, style and Send on a quiet footer. */}
      <div className="flex flex-col border border-line-strong bg-surface transition-colors focus-within:border-signal hover:border-faint">
        <Field label={m.learning_tutor_input()} hideLabel>
          {(control) => (
            <Textarea
              {...control}
              ref={composer}
              className="max-h-48 min-h-12 resize-none border-0 bg-transparent px-3 py-2.5 hover:border-0"
              placeholder={m.learning_tutor_placeholder()}
              maxLength={MAX_MESSAGE_LENGTH}
              value={input}
              onChange={(event) => onInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.shiftKey) return
                // Enter also confirms an IME composition.
                if (event.nativeEvent.isComposing) return
                event.preventDefault()
                onSend()
              }}
            />
          )}
        </Field>
        <div className="flex items-center justify-between gap-3 px-2 pb-2">
          <div className="flex min-w-0 gap-1.5">
            <TutorActivityBar value={activityMode} onChange={onActivityMode} />
            <StyleToggle value={tutorStyle} onChange={onStyle} />
          </div>
          {isLoading ? (
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              title={m.learning_tutor_stop()}
              onClick={onStop}
            >
              <SquareIcon aria-hidden className="fill-current" />
              <span className="sr-only">{m.learning_tutor_stop()}</span>
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              className="size-8"
              title={m.learning_tutor_send()}
              disabled={!input.trim()}
            >
              <ArrowUpIcon aria-hidden />
              <span className="sr-only">{m.learning_tutor_send()}</span>
            </Button>
          )}
        </div>
      </div>
    </form>
  )
}
