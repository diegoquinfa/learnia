import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '#/shared/api/client'
import { getLocale } from '#/shared/i18n/locale'
import { Button } from '#/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '#/shared/ui/dialog'
import { EmptyState, InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { Input } from '#/shared/ui/input'
import { rowsClass } from '#/shared/ui/page'
import { invitesQuery, useRefresh, type Invite } from './api'
import { ConfirmDialog } from './confirm-dialog'
import { courseRoleName, formatDate } from './labels'
import { RowsSkeleton } from './members-section'
import { inviteStatus, type InviteStatus } from './rules'
import { inviteFormSchema } from './schemas'

const STATUS: Record<InviteStatus, () => string> = {
  active: () => m.studio_invite_active(),
  revoked: () => m.studio_invite_revoked(),
  used: () => m.studio_invite_used(),
  expired: () => m.studio_invite_expired(),
}

export function InvitesList({ courseId }: { courseId: string }) {
  const { data, error, refetch } = useQuery(invitesQuery(courseId))
  const refresh = useRefresh()
  if (error) return <InlineError error={error} onRetry={() => void refetch()} />
  if (!data) return <RowsSkeleton />
  if (data.invites.length === 0) {
    return (
      <EmptyState title={m.studio_invites_empty_title()}>
        {m.studio_invites_empty_body()}
      </EmptyState>
    )
  }
  const now = new Date()
  return (
    <ul className={rowsClass}>
      {data.invites.map((invite) => {
        const status = inviteStatus(invite, now)
        const name = courseRoleName(invite.courseRole ?? 'student')
        return (
          <li
            key={invite.id}
            className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-col gap-2">
              <span className={status === 'active' ? 'text-ink' : 'text-muted-foreground'}>
                {name}
                {invite.canInvite ? `, ${m.studio_can_invite()}` : ''}
              </span>
              <span className="label-mono flex flex-wrap gap-x-6 gap-y-2 text-muted-foreground tabular-nums">
                <span>{STATUS[status]()}</span>
                <span>
                  {m.studio_invite_uses({ used: invite.usesCount, max: invite.maxUses })}
                </span>
                <span>
                  {m.studio_invite_expires({
                    date: formatDate(invite.expiresAt, getLocale()),
                  })}
                </span>
              </span>
            </div>
            {status === 'active' ? (
              <ConfirmDialog
                trigger={
                  <Button variant="destructive" size="sm" className="self-start">
                    {m.studio_invite_revoke()}
                    <span className="sr-only">{`: ${name}`}</span>
                  </Button>
                }
                title={m.studio_invite_revoke()}
                description={m.studio_invite_revoke_body()}
                confirmLabel={m.studio_invite_revoke()}
                onConfirm={async () => {
                  await api.delete(`/invites/${invite.id}`)
                  await refresh()
                }}
              />
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

export function CreateInvite({ courseId }: { courseId: string }) {
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState<string>()
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        // On open, not on close: the form would flash while the dialog leaves.
        if (next) setLink(undefined)
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {m.studio_invite_create()}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={link ? m.studio_invite_ready() : m.studio_invite_create()}
        description={link ? m.studio_invite_once() : undefined}
        // The link cannot be recovered, so a stray click must not lose it.
        onInteractOutside={(event) => {
          if (link) event.preventDefault()
        }}
      >
        {link ? (
          <InviteLink link={link} onDone={() => setOpen(false)} />
        ) : (
          <InviteForm courseId={courseId} onCreated={setLink} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function InviteLink({ link, onDone }: { link: string; onDone: () => void }) {
  const [copied, setCopied] = useState<boolean>()

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      // Plain http instances have no clipboard API.
      setCopied(false)
    }
  }

  return (
    <>
      <Field label={m.studio_invite_link()}>
        {(control) => (
          <Input
            {...control}
            readOnly
            autoFocus
            value={link}
            className="font-mono text-sm"
            onFocus={(event) => event.target.select()}
          />
        )}
      </Field>
      <p role="status" className="text-sm text-muted-foreground">
        {copied === undefined
          ? null
          : copied
            ? m.studio_invite_copied()
            : m.studio_invite_copy_failed()}
      </p>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          {m.studio_invite_done()}
        </Button>
        <Button onClick={() => void copy()}>{m.studio_invite_copy()}</Button>
      </DialogFooter>
    </>
  )
}

function InviteForm({
  courseId,
  onCreated,
}: {
  courseId: string
  onCreated: (link: string) => void
}) {
  const refresh = useRefresh()
  const [error, setError] = useState<unknown>()
  const form = useAppForm({
    defaultValues: {
      role: 'student' as 'student' | 'editor',
      canInvite: false,
      maxUses: '1',
      expiresInHours: '168',
    },
    validationLogic: submitThenChange,
    validators: { onDynamic: inviteFormSchema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        const { token } = await api.post<{ token: string; invite: Invite }>('/invites', {
          courseId,
          courseRole: value.role,
          // Editors can always invite; the flag only means something for students.
          canInvite: value.role === 'student' && value.canInvite,
          maxUses: Number(value.maxUses),
          expiresInHours: Number(value.expiresInHours),
        })
        onCreated(`${window.location.origin}/invite/${token}`)
        void refresh()
      } catch (caught) {
        setError(caught)
      }
    },
  })
  const role = useStore(form.store, (state) => state.values.role)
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
      <form.AppField name="role">
        {(field) => (
          <field.SelectField
            label={m.studio_invite_role()}
            hint={
              role === 'editor'
                ? m.studio_role_editor_hint()
                : m.studio_role_student_hint()
            }
            options={[
              { value: 'student', label: courseRoleName('student') },
              { value: 'editor', label: courseRoleName('editor') },
            ]}
          />
        )}
      </form.AppField>
      {role === 'student' ? (
        <form.AppField name="canInvite">
          {(field) => (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-soft">
              <input
                type="checkbox"
                className="size-4 accent-ink"
                checked={field.state.value}
                onChange={(event) => field.handleChange(event.target.checked)}
              />
              {m.studio_can_invite()}
            </label>
          )}
        </form.AppField>
      ) : null}
      <form.AppField name="maxUses">
        {(field) => (
          <field.TextField label={m.studio_invite_max_uses()} inputMode="numeric" />
        )}
      </form.AppField>
      <form.AppField name="expiresInHours">
        {(field) => (
          <field.SelectField
            label={m.studio_invite_expiry()}
            options={[
              { value: '24', label: m.studio_invite_days_1() },
              { value: '168', label: m.studio_invite_days_7() },
              { value: '720', label: m.studio_invite_days_30() },
            ]}
          />
        )}
      </form.AppField>
      {error ? <InlineError error={error} /> : null}
      <DialogFooter>
        <form.AppForm>
          <form.SubmitButton>{m.studio_invite_create()}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
