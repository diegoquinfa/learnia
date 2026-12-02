import { m } from '@learnia/i18n/messages'
import { useMutation } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Button } from '#/shared/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from '#/shared/ui/dialog'
import { InlineError } from '#/shared/ui/feedback'

export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  trigger: ReactNode
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => Promise<unknown>
}) {
  const [open, setOpen] = useState(false)
  const action = useMutation({
    mutationFn: onConfirm,
    onSuccess: () => setOpen(false),
  })
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) action.reset()
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={title} description={description} className="break-words">
        {action.error ? <InlineError error={action.error} /> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{m.common_cancel()}</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={action.isPending}
            aria-busy={action.isPending}
            onClick={() => action.mutate()}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
