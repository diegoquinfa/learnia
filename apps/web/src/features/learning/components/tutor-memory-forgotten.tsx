import { m } from '@learnia/i18n/messages'
import { useState } from 'react'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'

/** Forgetting a memory leaves the conversations that mentioned it; offer to delete them. */
export function TutorMemoryForgotten({
  onDeleteHistory,
}: {
  onDeleteHistory: () => Promise<void>
}) {
  const [deleted, setDeleted] = useState(false)
  return (
    <div role="status" className="flex flex-col items-start gap-2 border-l border-signal pl-3">
      <p className="text-sm text-muted-foreground">
        {deleted ? m.learning_memory_history_deleted() : m.learning_memory_forgotten_history()}
      </p>
      {deleted ? null : (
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
          onConfirm={async () => {
            await onDeleteHistory()
            setDeleted(true)
          }}
        />
      )}
    </div>
  )
}
