import { ERROR_CODES } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { errorMessage } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { InlineError } from '#/shared/ui/feedback'
import type { useTutorThread } from '../hooks/use-tutor-thread'
import { TutorMemorySheet } from './tutor-memory-sheet'
import { isFocusError } from './tutor-source'

type Thread = ReturnType<typeof useTutorThread>

/** Loads the page before the oldest message shown, when the saved thread has one. */
export function TutorEarlierMessages({ thread }: { thread: Thread }) {
  if (!thread.hasEarlier) return null
  return (
    <Button
      variant="outline"
      size="sm"
      className="self-center"
      // Best-effort like restore: the button stays for another try.
      onClick={() => void thread.loadEarlier().catch(() => {})}
    >
      {m.learning_tutor_earlier()}
    </Button>
  )
}

/** New conversation, history deletion and memory, with their failures. */
export function TutorThreadControls({ courseId, thread }: { courseId: string; thread: Thread }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => void thread.resetConversation()}>
          {m.learning_tutor_new_conversation()}
        </Button>
        <ConfirmDialog
          destructive
          trigger={
            <Button variant="outline" size="sm">
              {m.learning_tutor_history_delete()}
            </Button>
          }
          copy={{
            title: m.learning_tutor_history_delete_title(),
            description: m.learning_tutor_history_delete_description(),
            confirm: m.learning_tutor_history_delete_confirm(),
          }}
          onConfirm={thread.deleteHistory}
        />
        <TutorMemorySheet courseId={courseId} />
      </div>
      {thread.resetFailed ? (
        <InlineError onRetry={() => void thread.resetConversation()}>
          {m.learning_tutor_reset_error()}
        </InlineError>
      ) : null}
      {thread.syncFailed ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-destructive"
        >
          <span>{m.learning_tutor_sync_failed()}</span>
          <Button variant="outline" size="sm" onClick={thread.saveAsNew}>
            {m.learning_tutor_sync_save_new()}
          </Button>
          <Button variant="outline" size="sm" onClick={thread.reloadSaved}>
            {m.learning_tutor_sync_reload()}
          </Button>
        </div>
      ) : null}
    </>
  )
}

/** How the latest turn ended when it did not finish: a failure, or the learner's Stop. */
export function TutorTurnStatus({
  error,
  stopped,
  onRetry,
}: {
  error: Error | undefined
  stopped: boolean
  onRetry: () => void
}) {
  if (error) {
    return (
      // A rejected passage is reselected, never retried as it was.
      <InlineError onRetry={isFocusError(error) ? undefined : onRetry}>
        {Object.hasOwn(ERROR_CODES, error.message) ? errorMessage(error) : m.learning_tutor_error()}
        {isFocusError(error) ? ` ${m.learning_tutor_source_reselect()}` : null}
      </InlineError>
    )
  }
  if (!stopped) return null
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground"
    >
      <span>{m.learning_tutor_stopped()}</span>
      <Button variant="outline" size="sm" onClick={onRetry}>
        {m.common_retry()}
      </Button>
    </div>
  )
}
