import { m } from '@learnia/i18n/messages'
import { useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { z } from 'zod'
import { api } from '#/shared/api/client'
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

const ACCESS = {
  student: { courseRole: 'student', canInvite: false },
  student_invite: { courseRole: 'student', canInvite: true },
  editor: { courseRole: 'editor', canInvite: false },
} as const

const schema = z.object({
  access: z.enum(['student', 'student_invite', 'editor']),
  maxUses: z
    .string()
    .refine((value) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 1000, {
      error: () => m.learning_invite_max_uses_error(),
    }),
  days: z.enum(['1', '7', '30']),
})

/**
 * Creates a course invite link. Render it only when the course says `canInvite`.
 * After creating one it invalidates every query whose key starts with `invites`.
 */
export function CourseInviteDialog({
  courseId,
  canManage,
  children,
}: {
  courseId: string
  /** Owner, editor or super admin. The API lets anyone else invite plain students only. */
  canManage: boolean
  /** The trigger, one element that accepts a ref. Defaults to an outline "Invite" button. */
  children?: ReactNode
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        {children ?? <Button variant="outline">{m.learning_invite()}</Button>}
      </DialogTrigger>
      <DialogContent
        title={m.learning_invite_title()}
        description={m.learning_invite_body()}
      >
        {/* Unmounts on close, so the next invite starts from a clean form. */}
        <InviteForm courseId={courseId} canManage={canManage} />
      </DialogContent>
    </Dialog>
  )
}

function InviteForm({ courseId, canManage }: { courseId: string; canManage: boolean }) {
  const queryClient = useQueryClient()
  const [link, setLink] = useState<string>()
  const [error, setError] = useState<unknown>()
  const form = useAppForm({
    defaultValues: { access: 'student', maxUses: '1', days: '7' },
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        const { token } = await api.post<{ token: string }>('/invites', {
          courseId,
          ...ACCESS[value.access as keyof typeof ACCESS],
          maxUses: Number(value.maxUses),
          expiresInHours: Number(value.days) * 24,
        })
        setLink(`${window.location.origin}/invite/${encodeURIComponent(token)}`)
        void queryClient.invalidateQueries({ queryKey: ['invites'] })
      } catch (cause) {
        setError(cause)
      }
    },
  })

  if (link) {
    return (
      <>
        <CopyField
          label={m.learning_invite_link()}
          value={link}
          hint={m.learning_invite_once()}
          copy={{
            button: m.learning_copy(),
            copied: m.learning_copied(),
            failed: m.learning_copy_failed(),
          }}
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button>{m.learning_invite_done()}</Button>
          </DialogClose>
        </DialogFooter>
      </>
    )
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        // React bubbles through portals: keep a form around the trigger from submitting.
        event.stopPropagation()
        void form.handleSubmit()
      }}
    >
      {canManage ? (
        <form.AppField name="access">
          {(field) => (
            <field.SelectField
              label={m.learning_invite_access()}
              options={[
                { value: 'student', label: m.learning_invite_access_student() },
                {
                  value: 'student_invite',
                  label: m.learning_invite_access_student_invite(),
                },
                { value: 'editor', label: m.learning_invite_access_editor() },
              ]}
            />
          )}
        </form.AppField>
      ) : null}
      <form.AppField name="maxUses">
        {(field) => (
          <field.TextField label={m.learning_invite_max_uses()} inputMode="numeric" />
        )}
      </form.AppField>
      <form.AppField name="days">
        {(field) => (
          <field.SelectField
            label={m.learning_invite_expires()}
            options={[
              { value: '1', label: m.learning_invite_expires_1() },
              { value: '7', label: m.learning_invite_expires_7() },
              { value: '30', label: m.learning_invite_expires_30() },
            ]}
          />
        )}
      </form.AppField>
      {error ? <InlineError error={error} /> : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">{m.common_cancel()}</Button>
        </DialogClose>
        <form.AppForm>
          <form.SubmitButton>{m.learning_invite_create()}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
