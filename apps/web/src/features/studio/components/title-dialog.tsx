import { m } from '@learnia/i18n/messages'
import { useState, type ReactNode, type RefObject } from 'react'
import { z } from 'zod'
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '#/shared/ui/dialog'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { titleSchema } from '../lib/schemas'

type FormProps = {
  initial?: string
  submitLabel: string
  onSubmit: (title: string) => Promise<unknown>
}

/** Names a module or a lesson. */
export function TitleDialog({
  trigger,
  openedFrom,
  onClosed,
  title,
  ...form
}: FormProps & {
  /** Without one, it opens on mount: give it `openedFrom` and unmount it in `onClosed`. */
  trigger?: ReactNode
  openedFrom?: RefObject<HTMLButtonElement | null>
  onClosed?: () => void
  title: string
}) {
  const [open, setOpen] = useState(!trigger)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent
        title={title}
        onCloseAutoFocus={(event) => {
          onClosed?.()
          if (trigger) return
          event.preventDefault()
          openedFrom?.current?.focus()
        }}
      >
        <TitleForm {...form} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function TitleForm({
  initial = '',
  submitLabel,
  onSubmit,
  onDone,
}: FormProps & { onDone: () => void }) {
  const [error, setError] = useState<unknown>()
  const form = useAppForm({
    defaultValues: { title: initial },
    validationLogic: submitThenChange,
    validators: { onDynamic: z.object({ title: titleSchema }) },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        await onSubmit(value.title.trim())
        onDone()
      } catch (caught) {
        setError(caught)
      }
    },
  })
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="title">
        {(field) => <field.TextField label={m.studio_field_title()} autoComplete="off" autoFocus />}
      </form.AppField>
      {error ? <InlineError error={error} /> : null}
      <DialogFooter>
        <form.AppForm>
          <form.SubmitButton>{submitLabel}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
