import { m } from '@learnia/i18n/messages'
import { useBlocker } from '@tanstack/react-router'
import { useRef } from 'react'
import { Button } from '#/shared/ui/button'
import { Dialog, DialogContent, DialogFooter } from '#/shared/ui/dialog'

/** Render once per page. Asks before leaving it, also on reload or closing the tab. */
export function UnsavedGuard({ when }: { when: boolean }) {
  const opener = useRef<Element>(null)
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => current.pathname !== next.pathname,
    disabled: !when,
    withResolver: true,
  })
  return (
    <Dialog
      open={blocker.status === 'blocked'}
      onOpenChange={(open) => {
        if (!open) blocker.reset?.()
      }}
    >
      <DialogContent
        title={m.studio_unsaved_title()}
        description={m.studio_unsaved_body()}
        // No DialogTrigger here, so nothing returns the focus on its own.
        onOpenAutoFocus={() => {
          opener.current = document.activeElement
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (opener.current instanceof HTMLElement) opener.current.focus()
        }}
      >
        <DialogFooter>
          <Button variant="destructive" onClick={() => blocker.proceed?.()}>
            {m.studio_unsaved_leave()}
          </Button>
          <Button onClick={() => blocker.reset?.()}>{m.studio_unsaved_stay()}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
