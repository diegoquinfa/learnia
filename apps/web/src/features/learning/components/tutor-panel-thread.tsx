import { ERROR_CODES } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { MessageSquarePlusIcon, Trash2Icon } from 'lucide-react'
import { errorMessage } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { InlineError } from '#/shared/ui/feedback'
import type { useTutorThread } from '../hooks/use-tutor-thread'
import type { TutorHistoryItem } from '../api/tutor-thread.queries'
import { TutorHistorySheet } from './tutor-history-sheet'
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

// Compact header actions: the name stays for assistive tech, the title shows it on hover.
const iconAction = 'size-8 text-muted-foreground hover:bg-surface hover:text-ink'

/** New conversation, earlier conversations, and memory as header icons; history deletion sits inside the history. */
export function TutorThreadControls({
  courseId,
  lessonId,
  thread,
  empty,
  onContinue,
}: {
  courseId: string
  lessonId: string
  thread: Thread
  /** Nothing to set aside yet: a new conversation would be the same blank one. */
  empty: boolean
  /** An earlier conversation now continues in the panel. */
  onContinue: (item: TutorHistoryItem) => void
}) {
  return (
    <div className="flex items-center">
      <ConfirmDialog
        trigger={
          <Button
            variant="ghost"
            size="icon"
            className={iconAction}
            title={m.learning_tutor_new_conversation()}
            disabled={empty}
          >
            <MessageSquarePlusIcon aria-hidden />
            <span className="sr-only">{m.learning_tutor_new_conversation()}</span>
          </Button>
        }
        copy={{
          title: m.learning_tutor_new_conversation_title(),
          description: m.learning_tutor_new_conversation_description(),
          confirm: m.learning_tutor_new_conversation_confirm(),
        }}
        // A failed reset is reported in the panel, so the dialog closes either way.
        onConfirm={thread.resetConversation}
      />
      <TutorHistorySheet
        courseId={courseId}
        lessonId={lessonId}
        onContinue={async (item) => {
          await thread.continueFrom(item.id)
          onContinue(item)
        }}
        footer={
          <ConfirmDialog
            destructive
            trigger={
              <Button variant="ghost" size="sm" className="mt-4 self-start text-muted-foreground">
                <Trash2Icon aria-hidden />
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
        }
      />
      <TutorMemorySheet courseId={courseId} onDeleteHistory={thread.deleteHistory} />
    </div>
  )
}

/** Failures of the thread actions, shown above the composer. */
export function TutorThreadAlerts({ thread }: { thread: Thread }) {
  return (
    <>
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
