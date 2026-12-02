import { m } from '@learnia/i18n/messages'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { z } from 'zod'
import { api } from '#/shared/api/client'
import { invalidateInstanceInvites, inviteMaxUsesRange } from '#/shared/invites'
import { Button } from '#/shared/ui/button'
import { CopyField } from '#/shared/ui/copy-field'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from '#/shared/ui/dialog'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { inviteFormSchema, toInviteBody } from '../lib/invite'
import { roleOptions } from '../lib/labels'

const defaultValues: z.infer<typeof inviteFormSchema> = {
  instanceRole: 'learner',
  maxUses: '1',
  expiresInDays: '7',
}

export function CreateInviteDialog() {
  const [link, setLink] = useState<string>()
  return (
    <Dialog onOpenChange={(open) => open && setLink(undefined)}>
      <DialogTrigger asChild>
        <Button>{m.admin_invite_create()}</Button>
      </DialogTrigger>
      <DialogContent
        title={link ? m.admin_invite_ready() : m.admin_invite_create()}
        description={link ? m.admin_invite_ready_body() : m.admin_invite_create_body()}
        // The link cannot be recovered: a stray click outside must not discard it.
        onInteractOutside={(event) => {
          if (link) event.preventDefault()
        }}
      >
        {link ? <InviteLink link={link} /> : <InviteForm onCreated={setLink} />}
      </DialogContent>
    </Dialog>
  )
}

function InviteForm({ onCreated }: { onCreated: (link: string) => void }) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<unknown>()
  const form = useAppForm({
    defaultValues,
    validationLogic: submitThenChange,
    validators: { onDynamic: inviteFormSchema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        const { token } = await api.post<{ token: string }>(
          '/invites',
          toInviteBody(value),
        )
        onCreated(`${window.location.origin}/invite/${token}`)
        void invalidateInstanceInvites(queryClient)
      } catch (cause) {
        setError(cause)
      }
    },
  })

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="instanceRole">
        {(field) => (
          <field.SelectField
            label={m.admin_role()}
            hint={m.admin_invite_role_hint()}
            options={roleOptions()}
          />
        )}
      </form.AppField>
      <form.AppField name="maxUses">
        {(field) => (
          <field.TextField
            label={m.admin_invite_max_uses()}
            hint={m.admin_invite_max_uses_hint()}
            type="number"
            min={inviteMaxUsesRange.min}
            max={inviteMaxUsesRange.max}
            step={1}
            inputMode="numeric"
          />
        )}
      </form.AppField>
      <form.AppField name="expiresInDays">
        {(field) => (
          <field.SelectField
            label={m.admin_invite_expiry()}
            options={[
              { value: '1', label: m.admin_invite_one_day() },
              ...['7', '30', '90'].map((days) => ({
                value: days,
                label: m.admin_invite_days({ days }),
              })),
            ]}
          />
        )}
      </form.AppField>
      {error ? <InlineError error={error} /> : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{m.common_cancel()}</Button>
        </DialogClose>
        <form.AppForm>
          <form.SubmitButton>{m.admin_invite_submit()}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}

function InviteLink({ link }: { link: string }) {
  return (
    <>
      <CopyField
        autoFocus
        label={m.admin_invite_link()}
        value={link}
        copy={{
          button: m.admin_invite_copy(),
          copied: m.admin_invite_copied(),
          failed: m.admin_invite_copy_failed(),
        }}
      />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{m.common_close()}</Button>
        </DialogClose>
      </DialogFooter>
    </>
  )
}
