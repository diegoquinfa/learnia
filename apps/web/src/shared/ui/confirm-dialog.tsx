import { m } from '@learnia/i18n/messages'
import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type ReactElement, type RefObject } from 'react'
import { Button } from './button'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTrigger } from './dialog'
import { InlineError } from './feedback'
import { focusStatic } from './focus'

export function ConfirmDialog({
  trigger,
  openedFrom,
  onClosed,
  destructive,
  copy,
  onConfirm,
}: {
  /** Without one, the dialog opens on mount: give it `openedFrom` and unmount it in `onClosed`. */
  trigger?: ReactElement
  /** Gets the focus back when there is no trigger. */
  openedFrom?: RefObject<HTMLButtonElement | null>
  onClosed?: () => void
  destructive?: boolean
  copy: { title: string; description: string; confirm: string }
  onConfirm: () => Promise<unknown>
}) {
  const [open, setOpen] = useState(!trigger)
  const [shown, setShown] = useState({ ...copy, onConfirm })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const heading = useRef<Element>(null)
  const action = useMutation({
    // Offline must fail now, not queue the change and run it on reconnect.
    networkMode: 'always',
    mutationFn: shown.onConfirm,
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          // Keep the action and its copy in sync if the row refreshes while open.
          setShown({ ...copy, onConfirm })
          action.reset()
        }
        setOpen(next)
      }}
    >
      {trigger ? (
        <DialogTrigger asChild ref={triggerRef}>
          {trigger}
        </DialogTrigger>
      ) : null}
      <DialogContent
        title={shown.title}
        description={shown.description}
        className="break-words"
        onOpenAutoFocus={() => {
          opener.current = triggerRef.current ?? openedFrom?.current ?? null
          heading.current = opener.current?.closest('section')?.querySelector('h2') ?? null
        }}
        onCloseAutoFocus={(event) => {
          onClosed?.()
          if (opener.current?.isConnected && trigger) return
          event.preventDefault()
          if (opener.current?.isConnected) {
            opener.current.focus()
            return
          }
          focusStatic(
            heading.current?.isConnected ? heading.current : document.querySelector('main h1'),
          )
        }}
      >
        {action.isError ? <InlineError error={action.error} /> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{m.common_cancel()}</Button>
          </DialogClose>
          <Button
            variant={destructive ? 'destructive' : 'primary'}
            disabled={action.isPending || !open}
            aria-busy={action.isPending}
            onClick={() => {
              if (!open || action.isPending) return
              action.mutate(undefined, { onSuccess: () => setOpen(false) })
            }}
          >
            {shown.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
