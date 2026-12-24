import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '#/shared/api/client'
import { getLocale } from '#/shared/i18n/locale'
import {
  invalidateInvites,
  inviteStatus,
  type InviteStatus,
  type InviteTarget,
} from '#/shared/invites'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { CopyField } from '#/shared/ui/copy-field'
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '#/shared/ui/dialog'
import { EmptyState, InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { rowsClass } from '#/shared/ui/page'
import { invitesQuery, type Invite } from '../api/members.queries'
import { inviteFormSchema } from '../lib/course-schema'
import { courseRoleName, formatDate } from '../lib/labels'
import { RowsSkeleton } from './members-section'

const STATUS: Record<InviteStatus, () => string> = {
  active: () => m.studio_invite_active(),
  revoked: () => m.studio_invite_revoked(),
  used_up: () => m.studio_invite_used(),
  expired: () => m.studio_invite_expired(),
}

export function InvitesList({ target }: { target: InviteTarget }) {
  const { data, error, refetch } = useQuery(invitesQuery(target))
  const queryClient = useQueryClient()
  if (error) return <InlineError error={error} onRetry={() => void refetch()} />
  if (!data) return <RowsSkeleton />
  if (data.invites.length === 0) {
    return (
      <EmptyState title={m.studio_invites_empty_title()}>
        {'courseId' in target ? m.studio_invites_empty_body() : m.programs_invites_empty()}
      </EmptyState>
    )
  }
  const now = Date.now()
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
                <span>{m.studio_invite_uses({ used: invite.usesCount, max: invite.maxUses })}</span>
                <span>
                  {m.studio_invite_expires({
                    date: formatDate(invite.expiresAt, getLocale()),
                  })}
                </span>
              </span>
            </div>
            {status === 'active' ? (
              <ConfirmDialog
                destructive
                trigger={
                  <Button variant="destructive" size="sm" className="self-start">
                    {m.studio_invite_revoke()}
                    <span className="sr-only">{`: ${name}`}</span>
                  </Button>
                }
                copy={{
                  title: m.studio_invite_revoke(),
                  description:
                    'courseId' in target
                      ? m.studio_invite_revoke_body()
                      : m.programs_invite_revoke_body(),
                  confirm: m.studio_invite_revoke(),
                }}
                onConfirm={async () => {
                  await api.delete(`/invites/${invite.id}`)
                  await invalidateInvites(queryClient, target)
                }}
              />
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

export function CreateInvite({
  target,
  canManage,
}: {
  target: InviteTarget
  /** The API lets anyone else invite plain students only. */
  canManage: boolean
}) {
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
        <Button variant="outline">{m.learning_invite()}</Button>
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
          <InviteForm target={target} canManage={canManage} onCreated={setLink} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function InviteLink({ link, onDone }: { link: string; onDone: () => void }) {
  return (
    <>
      <CopyField
        autoFocus
        label={m.studio_invite_link()}
        value={link}
        copy={{
          button: m.studio_invite_copy(),
          copied: m.studio_invite_copied(),
          failed: m.studio_invite_copy_failed(),
        }}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          {m.studio_invite_done()}
        </Button>
      </DialogFooter>
    </>
  )
}

function InviteForm({
  target,
  canManage,
  onCreated,
}: {
  target: InviteTarget
  canManage: boolean
  onCreated: (link: string) => void
}) {
  const queryClient = useQueryClient()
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
          ...target,
          courseRole: value.role,
          // Editors can always invite; the flag only means something for students.
          canInvite: value.role === 'student' && value.canInvite,
          maxUses: Number(value.maxUses),
          expiresInHours: Number(value.expiresInHours),
        })
        onCreated(`${window.location.origin}/invite/${token}`)
        void invalidateInvites(queryClient, target)
      } catch (caught) {
        setError(caught)
      }
    },
  })
  const role = useStore(form.store, (state) => state.values.role)
  const choosesRole = canManage && 'courseId' in target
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
      {choosesRole ? (
        <form.AppField name="role">
          {(field) => (
            <field.SelectField
              label={m.studio_invite_role()}
              hint={role === 'editor' ? m.studio_role_editor_hint() : m.studio_role_student_hint()}
              options={[
                { value: 'student', label: courseRoleName('student') },
                { value: 'editor', label: courseRoleName('editor') },
              ]}
            />
          )}
        </form.AppField>
      ) : null}
      {choosesRole && role === 'student' ? (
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
        {(field) => <field.TextField label={m.studio_invite_max_uses()} inputMode="numeric" />}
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
