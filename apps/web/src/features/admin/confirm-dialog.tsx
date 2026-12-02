import { m } from '@learnia/i18n/messages'
import { useMutation } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Button } from '#/shared/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from '#/shared/ui/dialog'
import { InlineError } from '#/shared/ui/feedback'

type Copy = { title: string; description: string; confirm: string }

export function ConfirmDialog({
  trigger,
  triggerLabel,
  destructive,
  copy,
  onConfirm,
}: {
  trigger: string
  /** Accessible name when the visible text repeats in every row. */
  triggerLabel?: string
  destructive?: boolean
  copy: Copy
  onConfirm: () => Promise<unknown>
}) {
  const [open, setOpen] = useState(false)
  const opener = useRef<Element>(null)
  // Frozen while open: the action itself changes the props (Ban becomes Unban).
  const [shown, setShown] = useState(copy)
  const action = useMutation({
    // Offline must fail now, not queue the change and run it on reconnect.
    networkMode: 'always',
    mutationFn: onConfirm,
    onSuccess: () => setOpen(false),
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setShown(copy)
          action.reset()
        }
        setOpen(next)
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant={destructive ? 'destructive' : 'outline'}
          aria-label={triggerLabel}
        >
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={shown.title}
        description={shown.description}
        onOpenAutoFocus={() => {
          opener.current = document.activeElement
        }}
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) return
          // The action removed its own button: the page title is the nearest thing left.
          event.preventDefault()
          const title = document.querySelector<HTMLElement>('main h1')
          title?.setAttribute('tabindex', '-1')
          title?.focus({ preventScroll: true })
        }}
      >
        {action.error ? <InlineError error={action.error} /> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{m.common_cancel()}</Button>
          </DialogClose>
          <Button
            disabled={action.isPending || !open}
            aria-busy={action.isPending}
            onClick={() => action.mutate()}
          >
            {shown.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
